"use server";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { claimAnonymous } from "@/server/ai/agent";
import { audit, clientIp, createSession, getAnonKey, hashPassword, verifyPassword } from "@/server/auth";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import { safeInternalPath } from "@/lib/safe-path";
import { emailEnabled } from "@/server/email";
import { TERMS_VERSION } from "@/lib/legal";
import { getT } from "@/server/i18n";
import { sendVerificationCode } from "@/server/services/email-tokens";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; ok?: boolean; message?: string } | undefined;

/** Evita redirecionamento aberto: só caminhos internos (ver src/lib/safe-path.ts). */
function safeNext(next: FormDataEntryValue | null, fallback: string) {
  return safeInternalPath(next) ?? fallback;
}

// Hash bcrypt (custo 12) que não corresponde a nenhuma senha: compara mesmo quando o e-mail não
// existe, para o tempo de resposta não revelar quais e-mails têm conta.
const DUMMY_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO5x4dAgcTZTr.pAFVkSDSVhbJzA2dPx6";

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email("E-mail inválido"), password: z.string().min(1, "Informe a senha") });

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const ip = await clientIp();
  // três limites: IP + conta, a conta vinda de qualquer IP (força bruta distribuída) e o IP em qualquer conta
  const checks = await Promise.all([
    rateLimit(`login:${ip}:${parsed.data.email}`, LIMITS.login.limit, LIMITS.login.windowMs),
    rateLimit(`login-acct:${parsed.data.email}`, LIMITS.loginAccount.limit, LIMITS.loginAccount.windowMs),
    rateLimit(`login-ip:${ip}`, LIMITS.loginIp.limit, LIMITS.loginIp.windowMs),
  ]);
  const blocked = checks.find((c) => !c.ok);
  if (blocked) return { error: `Muitas tentativas. Tente de novo em ${Math.ceil(blocked.retryAfterSec / 60)} minutos.` };

  const user = await db.query.users.findFirst({ where: eq(users.email, parsed.data.email) });
  // mesma mensagem e mesmo tempo para e-mail inexistente e senha errada (não revela contas)
  const okPw = await verifyPassword(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !okPw) return { error: "E-mail ou senha incorretos." };
  if (user.status !== "ACTIVE") return { error: "Esta conta está suspensa. Fale com o suporte." };

  await createSession(user.id);
  await claimAnonymous(user.id, await getAnonKey(false));
  await audit(user.id, "auth.login", "user", user.id);
  const fallback = user.role === "ADMIN" ? "/admin" : user.role === "PROVIDER" ? "/fornecedor" : "/painel";
  const target = safeNext(fd.get("next"), fallback);
  if (!user.emailVerifiedAt && emailEnabled()) {
    // conta ainda sem e-mail confirmado: manda um código (se não houver um recente) e pede para digitar
    await sendVerificationCode(user.id, (await getT()).lang, { reuseActive: true });
    redirect(`/confirmar-email?next=${encodeURIComponent(target)}`);
  }
  redirect(target);
}

const signupSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome").max(80),
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  phone: z.string().trim().max(20).optional(),
  password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres").max(128),
  consent: z.literal("on", { message: "É preciso ter 18 anos ou mais e aceitar os termos de uso" }),
  marketing: z.string().optional(),
});

export async function signupAction(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { fieldErrors };
  }
  const rl = await rateLimit(`signup:${await clientIp()}`, LIMITS.signup.limit, LIMITS.signup.windowMs);
  if (!rl.ok) return { error: "Muitos cadastros a partir desta conexão. Tente mais tarde." };
  const exists = await db.query.users.findFirst({ where: eq(users.email, parsed.data.email), columns: { id: true } });
  if (exists) return { fieldErrors: { email: "Já existe uma conta com este e-mail. Entre com sua senha." } };

  const [u] = await db
    .insert(users)
    .values({
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone || null,
      passwordHash: await hashPassword(parsed.data.password),
      role: "CONSUMER",
      lgpdConsentAt: new Date(),
      marketingConsent: parsed.data.marketing === "on",
    })
    .returning();
  await createSession(u.id);
  await claimAnonymous(u.id, await getAnonKey(false));
  await audit(u.id, "auth.signup", "user", u.id, { termsVersion: TERMS_VERSION, marketing: parsed.data.marketing === "on" });
  const target = safeNext(fd.get("next"), "/painel");
  if (emailEnabled()) {
    await sendVerificationCode(u.id, (await getT()).lang);
    redirect(`/confirmar-email?next=${encodeURIComponent(target)}`);
  }
  redirect(target);
}
