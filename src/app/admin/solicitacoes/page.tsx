import type { Metadata } from "next";
import Link from "next/link";
import { count, desc, eq, type SQL } from "drizzle-orm";
import { BookingStatus, QuoteStatus } from "@/components/status";
import { Pager, pageParam } from "@/components/pager";
import { ScrollTabs } from "@/components/mobile-ui";
import { Button, EmptyState, PageTitle, Select } from "@/components/ui";
import { bookingStatusLabel, eventDateLabel, formatBRL, formatDate, quoteStatusLabel } from "@/lib/format";
import { db } from "@/server/db";
import { bookings, quoteRequests } from "@/server/db/schema";
import { categoryName } from "@/lib/i18n";
import { getT } from "@/server/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Solicitações e contratações", "Requests and bookings") };
}
export const dynamic = "force-dynamic";

const PAGE = 25;
const QUOTE_STATUSES = ["NEW", "IN_REVIEW", "AWAITING_INFO", "QUOTED", "PROPOSAL_ACCEPTED", "BOOKED", "COMPLETED", "CANCELLED", "DECLINED"] as const;
const BOOKING_STATUSES = ["PENDING_CONFIRMATION", "CONFIRMED", "COMPLETED", "CANCELLED"] as const;

type SP = { aba?: string; status?: string; pagina?: string };

export default async function AdminQuotes({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { lang, t } = await getT();
  const tab = sp.aba === "contratacoes" ? "contratacoes" : "solicitacoes";
  const page = pageParam(sp.pagina);
  const labels = {
    prev: t("Anterior", "Previous"),
    next: t("Próxima", "Next"),
    nav: t("Paginação", "Pagination"),
    of: (a: number, b: number, n: number) => t(`${a}–${b} de ${n}`, `${a}–${b} of ${n}`),
  };

  const tabs = [
    { key: "solicitacoes", label: t("Solicitações de orçamento", "Quote requests") },
    { key: "contratacoes", label: t("Reservas e contratações", "Reservations and bookings") },
  ];

  let body: React.ReactNode;
  if (tab === "solicitacoes") {
    const status = (QUOTE_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as (typeof QUOTE_STATUSES)[number]) : null;
    const where: SQL | undefined = status ? eq(quoteRequests.status, status) : undefined;
    const [[{ n }], rows, byStatus] = await Promise.all([
      db.select({ n: count() }).from(quoteRequests).where(where),
      db.query.quoteRequests.findMany({
        where,
        with: { provider: { columns: { tradeName: true } }, consumer: { columns: { name: true } }, category: true, event: { columns: { title: true, date: true, preferences: true } } },
        orderBy: desc(quoteRequests.createdAt),
        limit: PAGE,
        offset: (page - 1) * PAGE,
      }),
      db.select({ s: quoteRequests.status, n: count() }).from(quoteRequests).groupBy(quoteRequests.status),
    ]);
    const counts = new Map(byStatus.map((r) => [r.s, r.n]));
    body = (
      <>
        <form className="mt-4 flex items-end gap-2" role="search" aria-label={t("Filtrar solicitações", "Filter requests")}>
          <input type="hidden" name="aba" value="solicitacoes" />
          <div className="min-w-0 flex-1 md:flex-none">
            <label htmlFor="st" className="text-xs font-semibold">{t("Status", "Status")}</label>
            <Select id="st" name="status" defaultValue={status ?? ""} className="md:min-w-56">
              <option value="">{t("Todos", "All")} ({[...counts.values()].reduce((a, b) => a + b, 0)})</option>
              {QUOTE_STATUSES.map((s) => <option key={s} value={s}>{quoteStatusLabel(s, lang)} ({counts.get(s) ?? 0})</option>)}
            </Select>
          </div>
          <Button size="sm" variant="dark" className="max-md:h-12">{t("Filtrar", "Filter")}</Button>
        </form>
        {rows.length === 0 ? (
          <div className="mt-4"><EmptyState title={t("Nenhuma solicitação", "No requests")} body={t("Nada com esse filtro.", "Nothing matches this filter.")} /></div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="table-cards w-full min-w-[820px] text-sm">
              <thead><tr className="text-left text-ink-soft"><th className="py-2">{t("Pedido em", "Requested on")}</th><th>{t("Evento", "Event")}</th><th>{t("Cliente", "Customer")}</th><th>{t("Fornecedor", "Vendor")}</th><th>{t("Categoria", "Category")}</th><th>{t("Origem", "Source")}</th><th>{t("Status", "Status")}</th></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map((q) => (
                  <tr key={q.id} className="tc-grid">
                    <td className="py-2 max-md:col-span-2 max-md:text-xs max-md:text-ink-soft">{formatDate(q.createdAt, lang)}</td>
                    <td className="max-md:col-span-2 max-md:font-semibold">{q.event.title}<span className="block text-xs font-normal text-ink-soft">{eventDateLabel(q.event, lang)}</span></td>
                    <td data-label={t("Cliente", "Customer")}>{q.consumer.name}</td>
                    <td data-label={t("Fornecedor", "Vendor")}>{q.provider.tradeName}</td>
                    <td data-label={t("Categoria", "Category")}>{categoryName(q.category, lang)}</td>
                    <td data-label={t("Origem", "Source")}>{q.viaAi ? t("IA", "AI") : t("Catálogo", "Catalog")}</td>
                    <td className="max-md:col-span-2 max-md:!pt-2"><QuoteStatus status={q.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager basePath="/admin/solicitacoes" params={{ aba: "solicitacoes", status: status ?? undefined }} page={page} pageSize={PAGE} total={n} labels={labels} />
      </>
    );
  } else {
    const status = (BOOKING_STATUSES as readonly string[]).includes(sp.status ?? "") ? (sp.status as (typeof BOOKING_STATUSES)[number]) : null;
    const where: SQL | undefined = status ? eq(bookings.status, status) : undefined;
    const [[{ n }], rows, byStatus] = await Promise.all([
      db.select({ n: count() }).from(bookings).where(where),
      db.query.bookings.findMany({
        where,
        with: { provider: { columns: { tradeName: true } }, consumer: { columns: { name: true } }, event: { columns: { title: true, date: true, preferences: true } } },
        orderBy: desc(bookings.createdAt),
        limit: PAGE,
        offset: (page - 1) * PAGE,
      }),
      db.select({ s: bookings.status, n: count() }).from(bookings).groupBy(bookings.status),
    ]);
    const counts = new Map(byStatus.map((r) => [r.s, r.n]));
    body = (
      <>
        <form className="mt-4 flex items-end gap-2" role="search" aria-label={t("Filtrar contratações", "Filter bookings")}>
          <input type="hidden" name="aba" value="contratacoes" />
          <div className="min-w-0 flex-1 md:flex-none">
            <label htmlFor="st" className="text-xs font-semibold">{t("Status", "Status")}</label>
            <Select id="st" name="status" defaultValue={status ?? ""} className="md:min-w-72">
              <option value="">{t("Todos", "All")} ({[...counts.values()].reduce((a, b) => a + b, 0)})</option>
              {BOOKING_STATUSES.map((s) => <option key={s} value={s}>{bookingStatusLabel(s, lang)} ({counts.get(s) ?? 0})</option>)}
            </Select>
          </div>
          <Button size="sm" variant="dark" className="max-md:h-12">{t("Filtrar", "Filter")}</Button>
        </form>
        {rows.length === 0 ? (
          <div className="mt-4"><EmptyState title={t("Nenhuma reserva ou contratação", "No reservations or bookings")} body={t("Nada com esse filtro.", "Nothing matches this filter.")} /></div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="table-cards w-full min-w-[720px] text-sm">
              <thead><tr className="text-left text-ink-soft"><th className="py-2">{t("Aceita em", "Accepted on")}</th><th>{t("Evento", "Event")}</th><th>{t("Cliente", "Customer")}</th><th>{t("Fornecedor", "Vendor")}</th><th>{t("Valor", "Amount")}</th><th>{t("Status", "Status")}</th></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map((b) => (
                  <tr key={b.id} className="tc-grid">
                    <td className="py-2 max-md:col-span-2 max-md:text-xs max-md:text-ink-soft">{formatDate(b.createdAt, lang)}</td>
                    <td className="max-md:col-span-2 max-md:font-semibold">{b.event.title}<span className="block text-xs font-normal text-ink-soft">{eventDateLabel(b.event, lang)}</span></td>
                    <td data-label={t("Cliente", "Customer")}>{b.consumer.name}</td>
                    <td data-label={t("Fornecedor", "Vendor")}>{b.provider.tradeName}</td>
                    <td data-label={t("Valor", "Amount")} className="max-md:font-display max-md:text-lg max-md:font-bold">{formatBRL(b.amount)}</td>
                    <td className="max-md:self-end max-md:!pb-1.5"><BookingStatus status={b.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager basePath="/admin/solicitacoes" params={{ aba: "contratacoes", status: status ?? undefined }} page={page} pageSize={PAGE} total={n} labels={labels} />
      </>
    );
  }

  return (
    <>
      <div className="max-md:[&_p]:text-sm">
      <PageTitle
        title={t("Solicitações e contratações", "Requests and bookings")}
        subtitle={t("Solicitação = pedido de orçamento. Reserva = proposta aceita pelo cliente, aguardando o fornecedor. Contratação confirmada = as duas partes confirmaram. Valores não são processados pela Planfest.", "Request = quote request. Reservation = proposal accepted by the customer, waiting for the vendor. Confirmed booking = both sides confirmed. Amounts are not processed by Planfest.")}
      />
      </div>
      <ScrollTabs label={t("Tipo de registro", "Record type")} items={tabs.map((x) => ({ href: `/admin/solicitacoes?aba=${x.key}`, label: x.label, active: x.key === tab }))} />
      {body}
    </>
  );
}
