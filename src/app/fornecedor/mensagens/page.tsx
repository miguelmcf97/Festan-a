import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminThread } from "@/components/admin-thread";
import { BackLink } from "@/components/mobile-ui";
import { Flash } from "@/components/status";
import { requireUser } from "@/server/auth";
import { getT } from "@/server/i18n";
import { openThread } from "@/server/services/admin-messages";
import { myProvider } from "@/server/services/providers";
import { providerThreadMessageAction } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Mensagens da equipe Planfest", "Messages from the Planfest team") };
}

export default async function ProviderMessages({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const user = await requireUser(["PROVIDER"], "/fornecedor/mensagens");
  const prov = await myProvider(user.id);
  if (!prov) redirect("/seja-fornecedor");
  const sp = await searchParams;
  const { lang, t } = await getT();
  const messages = await openThread(prov.id, { id: user.id, side: "provider" });
  return (
    <div className="mx-auto max-w-2xl px-4 pt-5 md:pt-8">
      <div className="hidden md:block"><BackLink href="/fornecedor">{t("Painel", "Dashboard")}</BackLink></div>
      <h1 className="text-[1.75rem] font-bold md:mt-2 md:text-3xl">{t("Mensagens da equipe Planfest", "Messages from the Planfest team")}</h1>
      <p className="mb-5 text-ink-soft">{t("Aqui a equipe pede informações do seu cadastro e você tira dúvidas. Pedidos de clientes ficam em Pedidos.", "Here the team asks for profile information and you can ask questions. Customer requests are under Requests.")}</p>
      <Flash ok={sp.ok} erro={sp.erro} />
      <AdminThread messages={messages} viewer="provider" action={providerThreadMessageAction} lang={lang} t={t} placeholder={t("Escreva para a equipe Planfest.", "Write to the Planfest team.")} />
    </div>
  );
}
