import type { Metadata } from "next";
import { and, eq, gt, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { VerifyEmailForms } from "@/components/email-forms";
import { dashboardFor, getCurrentUser, safeNext } from "@/server/auth";
import { db } from "@/server/db";
import { emailTokens } from "@/server/db/schema";
import { emailEnabled } from "@/server/email";
import { getT } from "@/server/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Confirme seu e-mail", "Confirm your email"), robots: { index: false } };
}

export default async function ConfirmarEmail({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/confirmar-email");
  const target = safeNext(next) ?? dashboardFor(user.role);
  if (user.emailVerified || !emailEnabled()) redirect(target);
  const { t } = await getT();
  const active = await db.query.emailTokens.findFirst({
    where: and(eq(emailTokens.userId, user.id), eq(emailTokens.purpose, "VERIFY_EMAIL"), isNull(emailTokens.usedAt), gt(emailTokens.expiresAt, new Date())),
    columns: { id: true },
  });
  return (
    <div className="mx-auto max-w-md px-4 pt-12">
      <h1 className="text-3xl font-bold">{t("Confirme seu e-mail", "Confirm your email")}</h1>
      <p className="mt-2 text-ink-soft">
        {active
          ? t(`Enviamos um código de 6 números para ${user.email}. Digite abaixo para confirmar que o e-mail é seu.`, `We sent a 6-digit code to ${user.email}. Enter it below to confirm the email is yours.`)
          : t(`Para usar sua conta, confirme que ${user.email} é seu.`, `To use your account, confirm that ${user.email} is yours.`)}
      </p>
      <div className="mt-6"><VerifyEmailForms next={safeNext(next) ?? undefined} hasActiveCode={Boolean(active)} /></div>
    </div>
  );
}
