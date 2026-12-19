import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { headers } from "next/headers";

/**
 * Envio de e-mails transacionais (código de confirmação, redefinição de senha).
 *
 * Transporte, em ordem de preferência:
 *  1. RESEND_API_KEY      → API HTTP da Resend (recomendado na Netlify: sem porta SMTP)
 *  2. SMTP_URL ou SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS → qualquer servidor SMTP (Brevo, Zoho, Gmail Workspace…)
 *  3. MAIL_OUTBOX_DIR     → grava cada e-mail como .json numa pasta (testes automatizados; nunca em produção)
 *  4. APP_ENV=development → mostra o e-mail no terminal
 * Sem nenhum deles, o envio fica desligado e a confirmação de e-mail não é exigida (Administração → Lançamento avisa).
 */

export type Mail = { to: string; subject: string; text: string; html: string };
type Transport = { kind: "resend" | "smtp" | "outbox" | "console"; send: (m: Mail) => Promise<void> };

const isProd = () => process.env.APP_ENV === "production";

/**
 * Remetente. Sem MAIL_FROM: no SMTP usa a própria conta (o Gmail exige isso) e na Resend o
 * remetente de testes dela (só entrega no e-mail do dono da conta Resend — serve para conferir).
 */
export function mailFrom(): string {
  const explicit = process.env.MAIL_FROM?.trim();
  if (explicit) return explicit;
  if (!process.env.RESEND_API_KEY && process.env.SMTP_USER) return `Planfest <${process.env.SMTP_USER.trim()}>`;
  if (process.env.RESEND_API_KEY) return "Planfest <onboarding@resend.dev>";
  return "Planfest <nao-responda@planfest.com.br>";
}

/** Senha de app do Gmail aparece com espaços ("abcd efgh ijkl mnop"); o SMTP precisa dela sem. */
function smtpPass(): string {
  const raw = process.env.SMTP_PASS ?? "";
  return /gmail\.com$/i.test(process.env.SMTP_HOST ?? "") ? raw.replace(/\s+/g, "") : raw;
}

let cached: Transport | null | undefined;

function resolveTransport(): Transport | null {
  if (process.env.RESEND_API_KEY) {
    const key = process.env.RESEND_API_KEY;
    return {
      kind: "resend",
      async send(m) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ from: mailFrom(), to: [m.to], subject: m.subject, text: m.text, html: m.html }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) throw new Error(`Resend respondeu ${res.status}: ${(await res.text()).slice(0, 200)}`);
      },
    };
  }
  // SMTP só liga com a configuração completa: usuário sem senha (ex.: senha de app ainda não colada) não ativa nada
  const smtpReady = Boolean(process.env.SMTP_URL) || (Boolean(process.env.SMTP_HOST) && (!process.env.SMTP_USER || Boolean(process.env.SMTP_PASS)));
  if (smtpReady) {
    return {
      kind: "smtp",
      async send(m) {
        const nodemailer = await import("nodemailer");
        const port = Number(process.env.SMTP_PORT ?? 587);
        const transporter = process.env.SMTP_URL
          ? nodemailer.createTransport(process.env.SMTP_URL)
          : nodemailer.createTransport({
              host: process.env.SMTP_HOST,
              port,
              secure: port === 465,
              auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER.trim(), pass: smtpPass() } : undefined,
              connectionTimeout: 10_000,
              greetingTimeout: 10_000,
            });
        await transporter.sendMail({ from: mailFrom(), to: m.to, subject: m.subject, text: m.text, html: m.html });
      },
    };
  }
  if (process.env.MAIL_OUTBOX_DIR && !isProd()) {
    const dir = path.resolve(process.env.MAIL_OUTBOX_DIR);
    return {
      kind: "outbox",
      async send(m) {
        await mkdir(dir, { recursive: true });
        const file = path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`);
        await writeFile(file, JSON.stringify({ ...m, from: mailFrom(), at: new Date().toISOString() }, null, 2));
      },
    };
  }
  if (process.env.APP_ENV === "development") {
    return {
      kind: "console",
      async send(m) {
        console.info(`\n[e-mail] para ${m.to} — ${m.subject}\n${m.text}\n`);
      },
    };
  }
  return null;
}

function transport(): Transport | null {
  if (cached === undefined) cached = resolveTransport();
  return cached;
}

/** Há como enviar e-mails? Sem envio, não dá para exigir confirmação de e-mail nem recuperar senha. */
export function emailEnabled(): boolean {
  return transport() !== null;
}

/** Transporte em uso (para a lista de Lançamento). */
export function emailTransportKind(): Transport["kind"] | null {
  return transport()?.kind ?? null;
}

export async function sendMail(m: Mail): Promise<boolean> {
  return (await sendMailDetailed(m)).ok;
}

/** Como sendMail, mas devolve a mensagem de erro do provedor (para o e-mail de teste do Lançamento). */
export async function sendMailDetailed(m: Mail): Promise<{ ok: true } | { ok: false; error: string }> {
  const t = transport();
  if (!t) return { ok: false, error: "Nenhum envio configurado (RESEND_API_KEY ou SMTP_HOST/SMTP_URL)." };
  try {
    await t.send(m);
    return { ok: true };
  } catch (e) {
    const error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    console.error("[e-mail] falha no envio:", error);
    return { ok: false, error };
  }
}

export function testMail(to: string): Mail {
  return {
    to,
    subject: "Planfest: teste de envio de e-mail",
    text: "Se você recebeu esta mensagem, o envio de e-mails do Planfest está funcionando (código de confirmação e recuperação de senha).",
    html: layout("Envio de e-mail funcionando", "<p>Se você recebeu esta mensagem, o código de confirmação e a recuperação de senha do Planfest já podem ser enviados.</p>", "Mensagem de teste enviada pela Administração → Lançamento."),
  };
}

/**
 * Endereço público do site para links em e-mails. Em produção vem SEMPRE de APP_URL: montar o link
 * a partir do cabeçalho Host permitiria que alguém enviasse links de redefinição para outro domínio.
 */
export async function appBaseUrl(): Promise<string> {
  const fromEnv = process.env.APP_URL?.trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  // Netlify: endereço principal do site, gravado no build (next.config.ts) — confiável
  const netlify = process.env.NETLIFY_SITE_URL?.trim().replace(/\/$/, "");
  if (isProd() && netlify) return netlify;
  if (isProd()) throw new Error("APP_URL não configurado");
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  return `${host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https"}://${host}`;
}

// ───────────────────────────── Modelos ─────────────────────────────

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(title: string, body: string, footer: string) {
  return `<!doctype html><html><body style="margin:0;background:#FBF7F2;font-family:Figtree,Arial,sans-serif;color:#2A1846">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-size:22px;font-weight:700;margin:0 0 24px">Planfest</p>
<h1 style="font-size:20px;margin:0 0 16px">${esc(title)}</h1>
${body}
<p style="font-size:12px;color:#6B5B85;margin-top:32px">${esc(footer)}</p>
</div></body></html>`;
}

type Lang = "pt" | "en";
const first = (name: string) => esc(name.trim().split(/\s+/)[0] ?? "");

export function verificationCodeMail(to: string, name: string, code: string, lang: Lang): Mail {
  const pt = lang === "pt";
  const subject = pt ? `Seu código Planfest: ${code}` : `Your Planfest code: ${code}`;
  const intro = pt ? `Olá, ${first(name)}! Use este código para confirmar seu e-mail:` : `Hi ${first(name)}! Use this code to confirm your email:`;
  const note = pt ? "O código vale por 15 minutos. Se você não criou uma conta no Planfest, ignore este e-mail." : "The code is valid for 15 minutes. If you didn't create a Planfest account, ignore this email.";
  const footer = pt ? "Mensagem automática do Planfest. Não responda." : "Automatic message from Planfest. Do not reply.";
  return {
    to,
    subject,
    text: `${intro.replace(/&[a-z#0-9]+;/g, "")}\n\n${code}\n\n${note}`,
    html: layout(pt ? "Confirme seu e-mail" : "Confirm your email", `<p>${intro}</p><p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:24px 0">${code}</p><p>${esc(note)}</p>`, footer),
  };
}

export function passwordResetMail(to: string, name: string, link: string, lang: Lang): Mail {
  const pt = lang === "pt";
  const intro = pt ? `Olá, ${first(name)}! Recebemos um pedido para redefinir a senha da sua conta.` : `Hi ${first(name)}! We received a request to reset your account password.`;
  const cta = pt ? "Criar nova senha" : "Create a new password";
  const note = pt ? "O link vale por 30 minutos e só pode ser usado uma vez. Se não foi você, ignore este e-mail: sua senha continua a mesma." : "The link is valid for 30 minutes and works only once. If it wasn't you, ignore this email: your password stays the same.";
  const footer = pt ? "Mensagem automática do Planfest. Não responda." : "Automatic message from Planfest. Do not reply.";
  return {
    to,
    subject: pt ? "Redefinir sua senha do Planfest" : "Reset your Planfest password",
    text: `${intro.replace(/&[a-z#0-9]+;/g, "")}\n\n${cta}: ${link}\n\n${note}`,
    html: layout(
      pt ? "Redefinir senha" : "Reset password",
      `<p>${intro}</p><p style="margin:24px 0"><a href="${esc(link)}" style="background:#E5384F;color:#fff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:600">${cta}</a></p><p style="font-size:13px">${pt ? "Ou copie o endereço:" : "Or copy the address:"}<br>${esc(link)}</p><p>${esc(note)}</p>`,
      footer,
    ),
  };
}

export function passwordChangedMail(to: string, name: string, lang: Lang): Mail {
  const pt = lang === "pt";
  const msg = pt
    ? `Olá, ${first(name)}! A senha da sua conta Planfest acabou de ser alterada e todas as sessões abertas foram encerradas. Se não foi você, use "Esqueci minha senha" no site e fale com o suporte imediatamente.`
    : `Hi ${first(name)}! Your Planfest password was just changed and all open sessions were signed out. If it wasn't you, use "Forgot password" on the website and contact support immediately.`;
  return {
    to,
    subject: pt ? "Sua senha do Planfest foi alterada" : "Your Planfest password was changed",
    text: msg.replace(/&[a-z#0-9]+;/g, ""),
    html: layout(pt ? "Senha alterada" : "Password changed", `<p>${msg}</p>`, pt ? "Mensagem automática do Planfest." : "Automatic message from Planfest."),
  };
}

/** Aviso ao fornecedor: a equipe escreveu na conversa (o texto fica só na plataforma). */
export function adminMessageMail(to: string, name: string, link: string): Mail {
  const intro = `Olá, ${first(name)}! A equipe Planfest enviou uma mensagem sobre o seu cadastro.`;
  const note = "Por segurança, o conteúdo fica só dentro da plataforma. Entre na sua conta para ler e responder.";
  return {
    to,
    subject: "Nova mensagem da equipe Planfest",
    text: `${intro.replace(/&[a-z#0-9]+;/g, "")}\n\nLer mensagem: ${link}\n\n${note}`,
    html: layout(
      "Nova mensagem da equipe",
      `<p>${intro}</p><p style="margin:24px 0"><a href="${esc(link)}" style="background:#E5384F;color:#fff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:600">Ler mensagem</a></p><p>${esc(note)}</p>`,
      "Mensagem automática do Planfest. Responda pela plataforma.",
    ),
  };
}

/** Traduz os erros mais comuns do provedor em instruções (tela de Lançamento). */
export function explainMailError(error: string): string {
  if (/534|Application-specific password required|InvalidSecondFactor/i.test(error))
    return "O Gmail recebeu a senha NORMAL da conta. Em SMTP_PASS cole a SENHA DE APP de 16 letras (Conta Google de SMTP_USER → Segurança → Senhas de app) com o mesmo valor em todos os contextos (Production e Deploy Previews). Depois de trocar, faça um novo deploy.";
  if (/535|BadCredentials|Username and Password not accepted/i.test(error))
    return "O Gmail recusou o usuário ou a senha. Em SMTP_PASS use uma SENHA DE APP de 16 letras criada na própria conta de SMTP_USER (Conta Google → Segurança → Verificação em duas etapas ativada → Senhas de app), não a senha normal. Depois de trocar, faça um novo deploy.";
  if (/ETIMEDOUT|ECONNREFUSED|ENOTFOUND|timeout/i.test(error))
    return "Não foi possível conectar ao servidor de e-mail. Confira SMTP_HOST e SMTP_PORT (Gmail: smtp.gmail.com e 465).";
  if (/domain.*not verified|verify a domain/i.test(error))
    return "O domínio do remetente não está verificado no provedor. Verifique o domínio ou ajuste MAIL_FROM.";
  return error;
}
