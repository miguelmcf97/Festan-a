"use server";
import { and, eq, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit, clientIp, destroySession, hashPassword, requireUser, SESSION_COOKIE, verifyPassword } from "@/server/auth";
import { db } from "@/server/db";
import { sessions, users } from "@/server/db/schema";
import { getT } from "@/server/i18n";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import { anonymizeAccount } from "@/server/services/account";
import { invalidateCatalogCache } from "@/server/services/catalog-cache";
import { createHash } from "node:crypto";

export type AccountState = { error?: string; ok?: string } | undefined;

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(20).optional(),
});

/** Correção de dados (LGPD art. 18, III) e consentimento de novidades (art. 8º, §5º: revogável a qualquer momento). */
export async function updateAccountAction(_: AccountState, fd: FormData): Promise<AccountState> {
  const me = await requireUser(undefined, "/conta");
  const { t } = await getT();
  const parsed = profileSchema.safeParse({ name: fd.get("name"), phone: fd.get("phone") ?? undefined });
  if (!parsed.success) return { error: t("Informe seu nome (mín. 2 letras).", "Enter your name (min. 2 letters).") };
  const marketing = fd.get("marketing") === "on";
  const before = await db.query.users.findFirst({ where: eq(users.id, me.id), columns: { marketingConsent: true } });
  await db.update(users).set({ name: parsed.data.name, phone: parsed.data.phone || null, marketingConsent: marketing }).where(eq(users.id, me.id));
  await audit(me.id, "account.update", "user", me.id, before?.marketingConsent !== marketing ? { marketingConsent: marketing } : undefined);
  revalidatePath("/conta");
  return { ok: t("Dados salvos.", "Saved.") };
}

export async function changePasswordAction(_: AccountState, fd: FormData): Promise<AccountState> {
  const me = await requireUser(undefined, "/conta");
  const { t } = await getT();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  if (next.length < 8 || next.length > 128) return { error: t("A nova senha precisa ter pelo menos 8 caracteres.", "The new password must have at least 8 characters.") };
  const rl = await rateLimit(`pwchange:${me.id}`, LIMITS.login.limit, LIMITS.login.windowMs);
  if (!rl.ok) return { error: t("Muitas tentativas. Aguarde alguns minutos.", "Too many attempts. Wait a few minutes.") };
  const u = await db.query.users.findFirst({ where: eq(users.id, me.id), columns: { passwordHash: true } });
  if (!u || !(await verifyPassword(current, u.passwordHash))) return { error: t("A senha atual está incorreta.", "The current password is wrong.") };
  await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, me.id));
  // encerra as outras sessões; a atual continua
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
  const mine = createHash("sha256").update(token).digest("hex");
  await db.delete(sessions).where(and(eq(sessions.userId, me.id), ne(sessions.tokenHash, mine)));
  await audit(me.id, "account.password_change", "user", me.id);
  return { ok: t("Senha alterada. As outras sessões foram encerradas.", "Password changed. Other sessions were signed out.") };
}

/** Exclusão da conta (LGPD art. 18, VI). Pede a senha e a palavra EXCLUIR. */
export async function deleteAccountAction(_: AccountState, fd: FormData): Promise<AccountState> {
  const me = await requireUser(undefined, "/conta");
  const { t } = await getT();
  const rl = await rateLimit(`acct-del:${me.id}:${await clientIp()}`, LIMITS.accountDelete.limit, LIMITS.accountDelete.windowMs);
  if (!rl.ok) return { error: t("Muitas tentativas. Aguarde alguns minutos.", "Too many attempts. Wait a few minutes.") };
  if (String(fd.get("confirm") ?? "").trim().toUpperCase() !== "EXCLUIR") return { error: t("Digite EXCLUIR para confirmar.", "Type EXCLUIR to confirm.") };
  const u = await db.query.users.findFirst({ where: eq(users.id, me.id), columns: { passwordHash: true, role: true, isDemo: true } });
  if (!u || !(await verifyPassword(String(fd.get("password") ?? ""), u.passwordHash))) return { error: t("Senha incorreta.", "Wrong password.") };
  if (u.role === "ADMIN") return { error: t("Contas de administrador não podem ser excluídas aqui. Peça a outro administrador para tirar seu acesso de admin antes.", "Admin accounts can't be deleted here. Ask another admin to remove your admin access first.") };
  const r = await anonymizeAccount(me.id);
  if (!r.ok) {
    const n = r.blockers.quotes.length;
    return {
      error: t(
        `Você tem ${n} ${n === 1 ? "reserva ou contratação em andamento" : "reservas ou contratações em andamento"}. Cancele ou conclua antes de excluir a conta.`,
        `You have ${n} ${n === 1 ? "reservation or booking" : "reservations or bookings"} in progress. Cancel or complete them before deleting the account.`,
      ),
    };
  }
  await audit(me.id, "account.delete", "user", me.id);
  invalidateCatalogCache();
  await destroySession();
  redirect(`/?ok=${encodeURIComponent("Sua conta foi excluída. Obrigado por ter usado o Planfest.")}`);
}
