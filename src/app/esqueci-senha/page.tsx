import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/email-forms";
import { getT } from "@/server/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Esqueci minha senha", "Forgot password") };
}

export default async function EsqueciSenha() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-md px-4 pt-12">
      <h1 className="text-3xl font-bold">{t("Esqueci minha senha", "Forgot password")}</h1>
      <p className="mt-2 text-ink-soft">{t("Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.", "Enter your account email. We'll send a link for you to create a new password.")}</p>
      <div className="mt-6"><ForgotPasswordForm /></div>
    </div>
  );
}
