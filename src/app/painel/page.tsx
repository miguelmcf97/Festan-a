import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { CalendarDays, CalendarHeart, ChevronRight, MapPin, MessageCircleQuestion, ReceiptText, Users } from "lucide-react";
import { Flash, QuoteStatus } from "@/components/status";
import { EmptyState, LinkButton, PageTitle } from "@/components/ui";
import { eventDateLabel, eventTypeLabel, formatBRL, locationLabel } from "@/lib/format";
import { categoryName } from "@/lib/i18n";
import { getT } from "@/server/i18n";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { aiConversations, events } from "@/server/db/schema";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Minhas festas", "My parties") };
}

export default async function Painel({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const user = await requireUser(["CONSUMER"], "/painel");
  const sp = await searchParams;
  const { lang, t } = await getT();
  const evs = await db.query.events.findMany({
    where: eq(events.ownerId, user.id),
    orderBy: desc(events.createdAt),
    with: {
      location: true,
      quoteRequests: { with: { provider: { columns: { tradeName: true, isDemo: true } }, category: true, proposals: true }, orderBy: (q, { desc }) => [desc(q.updatedAt)] },
    },
  });
  const convs = await db.query.aiConversations.findMany({ where: eq(aiConversations.userId, user.id), columns: { id: true, eventId: true } });
  const convByEvent = new Map(convs.map((c) => [c.eventId, c.id]));
  // O que espera uma decisão do cliente agora (proposta recebida ou pergunta do fornecedor)
  const todo = evs.flatMap((e) => e.quoteRequests.filter((q) => q.status === "QUOTED" || q.status === "AWAITING_INFO").map((q) => ({ q, e })));
  const visible = evs.filter((e) => e.status !== "DONE" || e.quoteRequests.length > 0).filter((e) => (e.title !== "Novo evento" && e.title !== "New event") || e.quoteRequests.length > 0);

  return (
    <div className="mx-auto max-w-5xl px-4 pt-5 md:pt-8">
      <Flash {...sp} />
      <PageTitle title={`${t("Olá", "Hi")}, ${user.name.split(" ")[0]}`} subtitle={t("Suas festas, pedidos de orçamento e contratações.", "Your parties, quote requests and bookings.")} actions={<div className="hidden md:block"><LinkButton href="/planejar">{t("Planejar nova festa", "Plan a new party")}</LinkButton></div>} />

      <Link href="/painel/paginas" className="mb-6 flex items-center gap-4 rounded-2xl border border-line p-4 hover:border-ink">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-maracuja-soft text-ink"><CalendarHeart className="size-5" aria-hidden /></span>
        <span className="flex-1">
          <span className="block font-bold">{t("Página do evento e convites", "Event page and invitations")}</span>
          <span className="block text-sm text-ink-soft">{t("Fotos, história, confirmação de presença e presentes por Pix, num só lugar.", "Photos, story, RSVPs and Pix gifts, all in one place.")}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
      </Link>

      {todo.length > 0 && (
        <section className="mb-6 md:hidden" aria-labelledby="todo-title">
          <h2 id="todo-title" className="mb-2 flex items-center gap-2 text-lg font-bold">
            {t("Precisa de você", "Needs your attention")}
            <span className="rounded-full bg-pitanga px-2 text-sm text-white">{todo.length}</span>
          </h2>
          <ul className="space-y-2">
            {todo.map(({ q, e }) => {
              const open = q.proposals.find((p) => p.status === "SENT");
              const ask = q.status === "AWAITING_INFO";
              const I = ask ? MessageCircleQuestion : ReceiptText;
              return (
                <li key={q.id}>
                  <Link href={`/painel/solicitacoes/${q.id}`} className="flex items-center gap-3 rounded-2xl border border-pitanga/30 bg-pitanga-soft/50 p-3.5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-pitanga"><I className="size-5" aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{q.provider.tradeName}</span>
                      <span className="block truncate text-sm text-ink-soft">
                        {ask ? t("Fez uma pergunta — responda para receber a proposta", "Asked a question — reply to get the proposal") : open ? t(`Proposta de ${formatBRL(open.amount)} · ${e.title}`, `Proposal of ${formatBRL(open.amount)} · ${e.title}`) : e.title}
                      </span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {visible.length === 0 ? (
        <EmptyState title={t("Nenhuma festa por aqui ainda", "No parties here yet")} body={t("Comece descrevendo sua festa para a assistente. Ela monta o planejamento e indica fornecedores.", "Start by describing your party to the assistant. It builds the plan and suggests vendors.")} action={<LinkButton href="/planejar">{t("Planejar com IA", "Plan with AI")}</LinkButton>} />
      ) : (
        <div className="space-y-4 md:space-y-6">
          {visible.map((e) => {
            const quotes = e.quoteRequests.length;
            const proposals = e.quoteRequests.reduce((n, q) => n + q.proposals.filter((p) => p.status === "SENT").length, 0);
            return (
              <section key={e.id} className="rounded-2xl border border-line">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-4 md:p-5">
                  <div className="min-w-0">
                    <p className="text-sm text-ink-soft">{eventTypeLabel(e.type, lang)}</p>
                    <h2 className="text-xl font-bold md:text-2xl">{e.title}</h2>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
                      <span className="inline-flex items-center gap-1"><CalendarDays className="size-4" aria-hidden />{eventDateLabel(e, lang)}</span>
                      {e.location && <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden />{locationLabel(e.location)}</span>}
                      {e.guests && <span className="inline-flex items-center gap-1"><Users className="size-4" aria-hidden />{e.guests} {t("convidados", "guests")}</span>}
                      {e.budgetTotal && <span>{t("Orçamento", "Budget")} {formatBRL(e.budgetTotal)}</span>}
                    </p>
                  </div>
                  <div className="grid w-full grid-cols-1 gap-2 empty:hidden sm:flex sm:w-auto sm:flex-wrap">
                    {convByEvent.get(e.id) && <LinkButton href={`/planejar?c=${convByEvent.get(e.id)}`} variant="outline" size="sm">{t("Abrir planejamento", "Open plan")}</LinkButton>}
                    <LinkButton href={`/painel/paginas?evento=${e.id}`} variant="outline" size="sm">{t("Criar página do evento", "Create event page")}</LinkButton>
                    {proposals > 1 && <LinkButton href={`/painel/eventos/${e.id}`} variant="dark" size="sm">{t(`Comparar ${proposals} propostas`, `Compare ${proposals} proposals`)}</LinkButton>}
                  </div>
                </div>
                {quotes === 0 ? (
                  <p className="p-4 text-sm text-ink-soft md:p-5">{t("Nenhuma solicitação enviada ainda.", "No requests sent yet.")}</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {e.quoteRequests.map((q) => {
                      const open = q.proposals.find((p) => p.status === "SENT");
                      return (
                        <li key={q.id}>
                          <Link href={`/painel/solicitacoes/${q.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface md:flex-wrap md:px-5 md:py-3.5">
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold">{q.provider.tradeName}</p>
                              <p className="text-sm text-ink-soft">{categoryName(q.category, lang)}{open && ` · ${t("proposta de", "proposal of")} ${formatBRL(open.amount)}`}</p>
                            </div>
                            <QuoteStatus status={q.status} />
                            <ChevronRight className="size-5 shrink-0 text-ink-soft md:hidden" aria-hidden />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
