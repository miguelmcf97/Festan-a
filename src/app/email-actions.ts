"use server";
import { eq } from "drizzle-orm";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, dashboardFor, getCurrentUser, hashPassword } from "@/server/auth";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { emailEnabled } from "@/server/email";
import { getT } from "@/server/i18n";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import { checkVerificationCode, completePasswordReset, requestPasswordReset, sendVerificationCode } from "@/server/services/email-tokens";
import { safeInternalPath } from "@/lib/safe-path";

export type EmailFormState = { error?: string; ok?: string } | undefined;

// ───────────────────────── Confirmação de e-mail ─────────────────────────

export async function verifyEmailAction(_: EmailFormState, fd: FormData): Promise<EmailFormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/confirmar-email");
  const { t } = await getT();
  const rl = await rateLimit(`code-check:${await clientIp()}`, LIMITS.codeCheckIp.limit, LIMITS.codeCheckIp.windowMs);
  if (!rl.ok) return { error: t("Muitas tentativas. Aguarde alguns minutos.", "Too many attempts. Wait a few minutes.") };
  const r = await checkVerificationCode(user.id, String(fd.get("code") ?? ""));
  if (!r.ok) return { error: t(...r.error) };
  await audit(user.id, "auth.email_verified", "user", user.id);
  revalidatePath("/", "layout"); // tira a faixa "Confirme seu e-mail" do layout
  redirect(safeInternalPath(fd.get("next")) ?? dashboardFor(user.role));
}

export async function resendCodeAction(_: EmailFormState, _fd: FormData): Promise<EmailFormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/confirmar-email");
  const { lang, t } = await getT();
  const r = await sendVerificationCode(user.id, lang);
  if (!r.ok) return { error: t(...r.error) };
  return { ok: t(`Enviamos um novo código para ${user.email}.`, `We sent a new code to ${user.email}.`) };
}

/** Digitou o e-mail errado no cadastro? Enquanto não confirmar, pode corrigir e receber o código no endereço certo. */
export async function fixEmailAction(_: EmailFormState, fd: FormData): Promise<EmailFormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/confirmar-email");
  const { lang, t } = await getT();
  if (user.emailVerified) return { error: t("Seu e-mail já está confirmado.", "Your email is already confirmed.") };
  const parsed = z.string().trim().toLowerCase().email().max(200).safeParse(fd.get("email"));
  if (!parsed.success) return { error: t("Informe um e-mail válido.", "Enter a valid email.") };
  if (parsed.data === user.email) return { error: t("Esse já é o e-mail da conta.", "That is already the account email.") };
  const taken = await db.query.users.findFirst({ where: eq(users.email, parsed.data), columns: { id: true } });
  if (taken) return { error: t("Esse e-mail já pertence a outra conta.", "That email already belongs to another account.") };
  await db.update(users).set({ email: parsed.data }).where(eq(users.id, user.id));
  await audit(user.id, "auth.email_fixed", "user", user.id);
  const r = await sendVerificationCode(user.id, lang, { newAddress: true });
  if (!r.ok) return { error: t(...r.error) };
  return { ok: t(`E-mail corrigido. Enviamos o código para ${parsed.data}.`, `Email updated. We sent the code to ${parsed.data}.`) };
}

// ───────────────────────── Esqueci minha senha ─────────────────────────

export async function forgotPasswordAction(_: EmailFormState, fd: FormData): Promise<EmailFormState> {
  const { lang, t } = await getT();
  if (!emailEnabled()) return { error: t("A recuperação por e-mail está indisponível no momento. Fale com o suporte.", "Email recovery is unavailable right now. Contact support.") };
  const parsed = z.string().trim().toLowerCase().email().max(200).safeParse(fd.get("email"));
  if (!parsed.success) return { error: t("Informe um e-mail válido.", "Enter a valid email.") };
  const ip = await clientIp();
  const [byIp, byEmail] = await Promise.all([
    rateLimit(`reset-ip:${ip}`, LIMITS.resetIp.limit, LIMITS.resetIp.windowMs),
    rateLimit(`reset-email:${parsed.data}`, LIMITS.resetEmail.limit, LIMITS.resetEmail.windowMs),
  ]);
  if (!byIp.ok) return { error: t("Muitos pedidos a partir desta conexão. Tente mais tarde.", "Too many requests from this connection. Try again later.") };
  // A busca e o envio rodam depois da resposta: o tempo de resposta não revela se o e-mail tem conta.
  if (byEmail.ok) after(() => requestPasswordReset(parsed.data, lang).catch((e) => console.error("[redefinir-senha]", (e as Error).message)));
  return {
    ok: t(
      "Se houver uma conta com esse e-mail, enviamos um link para criar uma nova senha. Ele vale por 30 minutos. Confira também a caixa de spam.",
      "If there is an account with that email, we sent a link to create a new password. It is valid for 30 minutes. Check your spam folder too.",
    ),
  };
}

export async function resetPasswordAction(_: EmailFormState, fd: FormData): Promise<EmailFormState> {
  const { lang, t } = await getT();
  const token = String(fd.get("token") ?? "");
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (password.length < 8 || password.length > 128) return { error: t("A senha precisa ter pelo menos 8 caracteres.", "The password must have at least 8 characters.") };
  if (password !== confirm) return { error: t("As duas senhas não são iguais.", "The two passwords don't match.") };
  const rl = await rateLimit(`reset-use:${await clientIp()}`, LIMITS.codeCheckIp.limit, LIMITS.codeCheckIp.windowMs);
  if (!rl.ok) return { error: t("Muitas tentativas. Aguarde alguns minutos.", "Too many attempts. Wait a few minutes.") };
  const r = await completePasswordReset(token, await hashPassword(password), lang);
  if (!r.ok) return { error: t("Este link venceu ou já foi usado. Peça um novo em “Esqueci minha senha”.", "This link expired or was already used. Request a new one under “Forgot password”.") };
  await audit(r.userId, "auth.password_reset", "user", r.userId);
  redirect(`/entrar?ok=${encodeURIComponent("Senha alterada. Entre com a nova senha.")}`);
}
