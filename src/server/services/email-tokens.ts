import "server-only";
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db } from "../db";
import { emailTokens, sessions, users } from "../db/schema";
import { appBaseUrl, emailEnabled, passwordChangedMail, passwordResetMail, sendMail, verificationCodeMail } from "../email";
import { LIMITS, rateLimit } from "../security/rate-limit";

/**
 * Confirmação de e-mail (código de 6 dígitos) e redefinição de senha (link de uso único).
 * Regras em docs/REGRAS_DE_NEGOCIO.md §Contas.
 */

export const CODE_TTL_MIN = 15;
export const CODE_MAX_ATTEMPTS = 5;
export const RESET_TTL_MIN = 30;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
type Lang = "pt" | "en";
type Result = { ok: true } | { ok: false; error: [string, string] };

/** A confirmação de e-mail é exigida sempre que o site consegue enviar e-mails. */
export function emailVerificationRequired(): boolean {
  return emailEnabled();
}

/** Gera e envia um novo código, invalidando os anteriores. Limites: 1 por minuto e 6 por hora por conta. */
export async function sendVerificationCode(userId: string, lang: Lang, opts: { reuseActive?: boolean; newAddress?: boolean } = {}): Promise<Result> {
  const user = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { email: true, name: true, emailVerifiedAt: true, status: true } });
  if (!user || user.status !== "ACTIVE") return { ok: false, error: ["Conta indisponível.", "Account unavailable."] };
  if (user.emailVerifiedAt) return { ok: true };
  if (opts.reuseActive) {
    // no login: se ainda há um código válido, não manda outro (a pessoa pode já estar com ele no e-mail)
    const active = await db.query.emailTokens.findFirst({
      where: and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, "VERIFY_EMAIL"), isNull(emailTokens.usedAt), gt(emailTokens.expiresAt, new Date())),
      columns: { id: true },
    });
    if (active) return { ok: true };
  }
  // endereço recém-corrigido não espera o intervalo de 1 minuto (o limite por hora continua valendo)
  const gap = opts.newAddress ? { ok: true, retryAfterSec: 0 } : await rateLimit(`code-gap:${userId}`, LIMITS.codeSendGap.limit, LIMITS.codeSendGap.windowMs);
  if (!gap.ok) return { ok: false, error: [`Aguarde ${gap.retryAfterSec} segundos para pedir outro código.`, `Wait ${gap.retryAfterSec} seconds to request another code.`] };
  const hour = await rateLimit(`code-hour:${userId}`, LIMITS.codeSend.limit, LIMITS.codeSend.windowMs);
  if (!hour.ok) return { ok: false, error: ["Você pediu muitos códigos. Tente de novo daqui a uma hora.", "Too many codes requested. Try again in an hour."] };

  await db.update(emailTokens).set({ usedAt: new Date() }).where(and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, "VERIFY_EMAIL"), isNull(emailTokens.usedAt)));
  const id = randomUUID();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(emailTokens).values({
    id,
    userId,
    purpose: "VERIFY_EMAIL",
    tokenHash: sha256(`${id}:${code}`),
    expiresAt: new Date(Date.now() + CODE_TTL_MIN * 60_000),
  });
  const sent = await sendMail(verificationCodeMail(user.email, user.name, code, lang));
  if (!sent) return { ok: false, error: ["Não conseguimos enviar o e-mail agora. Tente reenviar em instantes.", "We couldn't send the email right now. Try resending in a moment."] };
  return { ok: true };
}

/** Confere o código digitado. Cinco erros invalidam o código; acerto marca o e-mail como confirmado. */
export async function checkVerificationCode(userId: string, input: string): Promise<Result> {
  const code = input.replace(/\D/g, "");
  if (code.length !== 6) return { ok: false, error: ["Digite os 6 números do código.", "Enter the 6 digits of the code."] };
  const tok = await db.query.emailTokens.findFirst({
    where: and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, "VERIFY_EMAIL"), isNull(emailTokens.usedAt)),
    orderBy: desc(emailTokens.createdAt),
  });
  if (!tok || tok.expiresAt < new Date()) return { ok: false, error: ["O código expirou. Clique em “Enviar novo código”.", "The code expired. Click “Send a new code”."] };
  if (tok.attempts >= CODE_MAX_ATTEMPTS) return { ok: false, error: ["Muitas tentativas com este código. Peça um novo.", "Too many attempts with this code. Request a new one."] };
  const a = Buffer.from(sha256(`${tok.id}:${code}`));
  const b = Buffer.from(tok.tokenHash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    const [row] = await db.update(emailTokens).set({ attempts: tok.attempts + 1 }).where(eq(emailTokens.id, tok.id)).returning({ attempts: emailTokens.attempts });
    const left = CODE_MAX_ATTEMPTS - row.attempts;
    return left > 0
      ? { ok: false, error: [`Código incorreto. Você ainda tem ${left} ${left === 1 ? "tentativa" : "tentativas"}.`, `Wrong code. ${left} ${left === 1 ? "attempt" : "attempts"} left.`] }
      : { ok: false, error: ["Código incorreto. Peça um novo código.", "Wrong code. Request a new code."] };
  }
  const now = new Date();
  await db.update(emailTokens).set({ usedAt: now }).where(eq(emailTokens.id, tok.id));
  await db.update(users).set({ emailVerifiedAt: now }).where(eq(users.id, userId));
  return { ok: true };
}

/**
 * Pedido de "Esqueci minha senha". Sempre termina sem revelar se o e-mail tem conta.
 * Só contas ativas e reais recebem o link.
 */
export async function requestPasswordReset(email: string, lang: Lang): Promise<void> {
  const user = await db.query.users.findFirst({ where: eq(users.email, email), columns: { id: true, email: true, name: true, status: true, isDemo: true } });
  if (!user || user.status !== "ACTIVE" || user.isDemo) return;
  await db.update(emailTokens).set({ usedAt: new Date() }).where(and(eq(emailTokens.userId, user.id), eq(emailTokens.purpose, "RESET_PASSWORD"), isNull(emailTokens.usedAt)));
  const token = randomBytes(32).toString("base64url");
  await db.insert(emailTokens).values({
    userId: user.id,
    purpose: "RESET_PASSWORD",
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + RESET_TTL_MIN * 60_000),
  });
  const link = `${await appBaseUrl()}/redefinir-senha?token=${token}`;
  await sendMail(passwordResetMail(user.email, user.name, link, lang));
}

async function findReset(token: string) {
  if (!/^[A-Za-z0-9_-]{30,60}$/.test(token)) return null;
  return db.query.emailTokens.findFirst({
    where: and(eq(emailTokens.tokenHash, sha256(token)), eq(emailTokens.purpose, "RESET_PASSWORD"), isNull(emailTokens.usedAt), gt(emailTokens.expiresAt, new Date())),
  });
}

/** O link ainda vale? (para a página mostrar o formulário ou o aviso de link vencido) */
export async function resetTokenValid(token: string): Promise<boolean> {
  return Boolean(await findReset(token));
}

/**
 * Troca a senha a partir do link. Encerra todas as sessões, confirma o e-mail (quem recebeu o link
 * provou ser dono dele) e avisa por e-mail que a senha mudou.
 */
export async function completePasswordReset(token: string, passwordHash: string, lang: Lang): Promise<{ ok: true; userId: string } | { ok: false }> {
  const tok = await findReset(token);
  if (!tok) return { ok: false };
  // marca como usado de forma atômica: dois envios simultâneos não usam o mesmo link
  const [claimed] = await db
    .update(emailTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(emailTokens.id, tok.id), isNull(emailTokens.usedAt)))
    .returning({ id: emailTokens.id });
  if (!claimed) return { ok: false };
  const user = await db.query.users.findFirst({ where: eq(users.id, tok.userId), columns: { email: true, name: true, status: true, emailVerifiedAt: true } });
  if (!user || user.status !== "ACTIVE") return { ok: false };
  await db.update(users).set({ passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? new Date() }).where(eq(users.id, tok.userId));
  await db.delete(sessions).where(eq(sessions.userId, tok.userId));
  await db.update(emailTokens).set({ usedAt: new Date() }).where(and(eq(emailTokens.userId, tok.userId), isNull(emailTokens.usedAt)));
  await sendMail(passwordChangedMail(user.email, user.name, lang));
  return { ok: true, userId: tok.userId };
}
