import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/email-forms";
import { getT } from "@/server/i18n";
import { resetTokenValid } from "@/server/services/email-tokens";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  // o link carrega o token: nenhuma página externa pode recebê-lo pelo Referer
  return { title: t("Criar nova senha", "Create a new password"), referrer: "no-referrer", robots: { index: false } };
}

export default async function RedefinirSenha({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const { t } = await getT();
  const valid = token ? await resetTokenValid(token) : false;
  return (
    <div className="mx-auto max-w-md px-4 pt-12">
      <h1 className="text-3xl font-bold">{t("Criar nova senha", "Create a new password")}</h1>
      {valid ? (
        <>
          <p className="mt-2 text-ink-soft">{t("Depois de salvar, todas as sessões abertas da conta serão encerradas.", "After saving, every open session of the account will be signed out.")}</p>
          <div className="mt-6"><ResetPasswordForm token={token} /></div>
        </>
      ) : (
        <div className="mt-4 space-y-4">
          <p className="text-ink-soft">{t("Este link venceu ou já foi usado. Os links valem por 30 minutos e funcionam uma única vez.", "This link expired or was already used. Links are valid for 30 minutes and work only once.")}</p>
          <Link href="/esqueci-senha" className="inline-block rounded-xl bg-pitanga px-4 py-2.5 font-semibold text-white">{t("Pedir novo link", "Request a new link")}</Link>
        </div>
      )}
    </div>
  );
}
