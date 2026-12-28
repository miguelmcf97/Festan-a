import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge, DemoBadge, EmptyState, LinkButton, PageTitle } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { getT } from "@/server/i18n";
import { adminInbox } from "@/server/services/admin-messages";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Mensagens com fornecedores", "Messages with vendors") };
}

export default async function AdminMessages() {
  const { lang, t } = await getT();
  const rows = await adminInbox();
  return (
    <>
      <PageTitle
        title={t("Mensagens com fornecedores", "Messages with vendors")}
        subtitle={t("Peça dados que faltam no cadastro, confira documentos e dê avisos. Para começar uma conversa, abra o fornecedor em Fornecedores → Mensagem.", "Ask for missing profile data, check documents and send notices. To start a conversation, open the vendor under Vendors → Message.")}
        actions={<LinkButton href="/admin/fornecedores" variant="outline" size="sm">{t("Ver fornecedores", "See vendors")}</LinkButton>}
      />
      {rows.length === 0 ? (
        <EmptyState title={t("Nenhuma conversa ainda", "No conversations yet")} body={t("Quando você ou um fornecedor escrever, a conversa aparece aqui.", "When you or a vendor writes, the conversation shows up here.")} />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
          {rows.map((r) => (
            <li key={r.providerId}>
              <Link href={`/admin/mensagens/${r.providerId}`} className="flex items-center gap-3 p-4 hover:bg-surface">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{r.provider.tradeName}</span>
                    {r.unread > 0 && <Badge tone="red">{r.unread} {t(r.unread === 1 ? "nova" : "novas", "new")}</Badge>}
                    {r.provider.isDemo && <DemoBadge />}
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-ink-soft">
                    {r.lastFromAdmin ? t("Você: ", "You: ") : ""}{r.lastBody}
                  </span>
                  <span className="text-xs text-ink-soft">{r.last ? formatDateTime(r.last, lang) : ""} · {r.total} {t(r.total === 1 ? "mensagem" : "mensagens", r.total === 1 ? "message" : "messages")}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
