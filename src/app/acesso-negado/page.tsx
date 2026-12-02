import { LinkButton } from "@/components/ui";
import { getT } from "@/server/i18n";
import { dashboardFor, getCurrentUser } from "@/server/auth";

export default async function AcessoNegado() {
  const { t } = await getT();
  const user = await getCurrentUser();
  return (
    <div className="mx-auto max-w-md px-4 pt-16 text-center">
      <h1 className="text-3xl font-bold">{t("Esta área é de outro tipo de conta", "This area belongs to another account type")}</h1>
      <p className="mt-2 text-ink-soft">{t("Você está conectado com uma conta sem permissão para esta página.", "You are signed in with an account that cannot access this page.")}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {user && <LinkButton href={dashboardFor(user.role)}>{t("Ir para o meu painel", "Go to my dashboard")}</LinkButton>}
        <LinkButton href="/" variant="outline">{t("Voltar ao início", "Back to home")}</LinkButton>
      </div>
    </div>
  );
}
