import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { Flash } from "@/components/status";
import { Button, Input, PageTitle, Panel } from "@/components/ui";
import Link from "next/link";
import { BadgeCheck, CalendarClock, MessageSquareWarning, Star } from "lucide-react";
import { TodoRow } from "@/components/mobile-ui";
import { formatBRL } from "@/lib/format";
import { plural } from "@/lib/plural";
import { db } from "@/server/db";
import { getT } from "@/server/i18n";
import { getAiMessageLimit } from "@/server/services/ai-usage";
import { aiLimitAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Indicadores", "Metrics") };
}
export const dynamic = "force-dynamic";

/** Indicadores. Com `real = true`, dados de demonstração (is_demo) ficam fora de todas as contas. */
async function kpis(real: boolean) {
  const on = (frag: ReturnType<typeof sql>) => (real ? frag : sql``);
  const realUser = (col: ReturnType<typeof sql>) => on(sql`AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = ${col} AND u.is_demo)`);
  const realProv = (col: ReturnType<typeof sql>) => on(sql`AND NOT EXISTS (SELECT 1 FROM providers p WHERE p.id = ${col} AND p.is_demo)`);
  const q = sql.raw;
  const realQuote = sql`${realUser(q("q.consumer_id"))} ${realProv(q("q.provider_id"))}`;
  const realBooking = sql`${realUser(q("b.consumer_id"))} ${realProv(q("b.provider_id"))}`;
  const r = await db.execute<Record<string, number>>(sql`
    SELECT
      (SELECT count(*)::int FROM users WHERE role='CONSUMER' ${on(sql`AND NOT is_demo`)}) AS consumers,
      (SELECT count(*)::int FROM users WHERE role='CONSUMER' AND created_at > now() - interval '30 days' ${on(sql`AND NOT is_demo`)}) AS consumers30,
      (SELECT count(*)::int FROM providers WHERE true ${on(sql`AND NOT is_demo`)}) AS providers,
      (SELECT count(*)::int FROM providers WHERE status='APPROVED' ${on(sql`AND NOT is_demo`)}) AS providers_approved,
      (SELECT count(*)::int FROM providers WHERE status='PENDING_REVIEW' ${on(sql`AND NOT is_demo`)}) AS providers_pending,
      (SELECT count(DISTINCT provider_id)::int FROM quote_requests q WHERE first_response_at > now() - interval '30 days' ${realQuote}) AS providers_active,
      (SELECT count(*)::int FROM quote_requests q WHERE created_at > now() - interval '30 days' ${realQuote}) AS quotes30,
      (SELECT count(*)::int FROM quote_requests q WHERE created_at > now() - interval '30 days' AND first_response_at IS NOT NULL ${realQuote}) AS quotes30_responded,
      (SELECT count(*)::int FROM quote_requests q WHERE created_at > now() - interval '30 days' AND via_ai ${realQuote}) AS quotes30_ai,
      (SELECT count(*)::int FROM bookings b WHERE status IN ('CONFIRMED','COMPLETED') ${realBooking}) AS bookings,
      (SELECT count(*)::int FROM bookings b WHERE status='PENDING_CONFIRMATION' ${realBooking}) AS reservations,
      (SELECT coalesce(sum(amount),0)::bigint FROM bookings b WHERE status IN ('CONFIRMED','COMPLETED') ${realBooking}) AS gmv,
      (SELECT count(DISTINCT event_id)::int FROM quote_requests q WHERE true ${realQuote}) AS events_with_quotes,
      (SELECT count(DISTINCT event_id)::int FROM bookings b WHERE status IN ('CONFIRMED','COMPLETED') ${realBooking}) AS events_booked,
      (SELECT count(*)::int FROM ai_conversations c WHERE true ${realUser(q("c.user_id"))}) AS conversations,
      (SELECT count(*)::int FROM ai_conversations c WHERE (c.user_id IS NULL OR c.origin_anon_key IS NOT NULL) ${realUser(q("c.user_id"))}) AS conversations_visitors,
      (SELECT count(*)::int FROM ai_conversations c WHERE EXISTS (SELECT 1 FROM quote_requests q WHERE q.event_id = c.event_id) ${realUser(q("c.user_id"))}) AS conversations_converted,
      (SELECT coalesce(sum(cost_micro_usd),0)::bigint FROM ai_conversations c WHERE true ${realUser(q("c.user_id"))}) AS ai_cost_micro,
      (SELECT count(*)::int FROM ai_messages m JOIN ai_conversations c ON c.id = m.conversation_id WHERE m.role='USER' ${realUser(q("c.user_id"))}) AS ai_user_messages,
      (SELECT count(*)::int FROM reviews r WHERE status='PENDING' ${realProv(q("r.provider_id"))}) AS reviews_pending,
      (SELECT count(*)::int FROM complaints x WHERE status IN ('OPEN','IN_REVIEW') ${realUser(q("x.reporter_id"))}) AS complaints_open
  `);
  return r[0] as Record<string, number>;
}

const usd = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
const usdEn = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string; demo?: string }> }) {
  const sp = await searchParams;
  const { lang, t } = await getT();
  const real = sp.demo === "0";
  const [k, aiLimit] = await Promise.all([kpis(real), getAiMessageLimit()]);
  const pl = (n: number, pt: [string, string], en: [string, string]) => (lang === "en" ? plural(Number(n), en[0], en[1], "en-US") : plural(Number(n), pt[0], pt[1]));
  const pct = (a: number, b: number) => (b ? `${Math.round((Number(a) / Number(b)) * 100)}%` : "—");
  const setting = await db.query.platformSettings.findFirst({ where: (s, { eq }) => eq(s.key, "monetization") });
  const commission = Number((setting?.value as { commissionRate?: number } | undefined)?.commissionRate ?? 0);

  const sections: { title: string; items: { label: string; value: string; hint?: string }[] }[] = [
    {
      title: t("Oferta", "Supply"),
      items: [
        { label: t("Fornecedores cadastrados", "Registered vendors"), value: String(k.providers) },
        { label: t("Aprovados", "Approved"), value: String(k.providers_approved) },
        { label: t("Aguardando aprovação", "Waiting for approval"), value: String(k.providers_pending) },
        { label: t("Ativos (responderam em 30 dias)", "Active (replied in 30 days)"), value: String(k.providers_active) },
      ],
    },
    {
      title: t("Demanda", "Demand"),
      items: [
        { label: t("Clientes cadastrados", "Registered customers"), value: String(k.consumers), hint: t(`${k.consumers30} nos últimos 30 dias`, `${k.consumers30} in the last 30 days`) },
        {
          label: t("Conversas com a IA", "AI conversations"),
          value: String(k.conversations),
          // 2º teste: separar visitantes (sem login) de clientes cadastrados
          hint: t(
            `${k.conversations - k.conversations_visitors} de clientes cadastrados · ${k.conversations_visitors} de visitantes (iniciadas sem login) · ${plural(Number(k.ai_user_messages), "mensagem", "mensagens")}`,
            `${k.conversations - k.conversations_visitors} from registered customers · ${k.conversations_visitors} from visitors (started without sign-in) · ${plural(Number(k.ai_user_messages), "message", "messages", "en-US")}`,
          ),
        },
        { label: t("Conversa → solicitação", "Conversation → request"), value: pct(k.conversations_converted, k.conversations), hint: t("conversas cujo evento gerou pedido", "conversations whose event produced a request") },
        { label: t("Solicitações (30 dias)", "Requests (30 days)"), value: String(k.quotes30), hint: pl(k.quotes30_ai, ["originada pela IA", "originadas pela IA"], ["started by the AI", "started by the AI"]) },
      ],
    },
    {
      title: t("Liquidez e receita", "Liquidity and revenue"),
      items: [
        { label: t("Taxa de resposta (30 dias)", "Response rate (30 days)"), value: pct(k.quotes30_responded, k.quotes30) },
        { label: t("Evento → contratação", "Event → booking"), value: pct(k.events_booked, k.events_with_quotes) },
        { label: t("Contratações confirmadas", "Confirmed bookings"), value: String(k.bookings), hint: pl(k.reservations, ["reserva aguardando confirmação", "reservas aguardando confirmação"], ["reservation waiting for confirmation", "reservations waiting for confirmation"]) },
        { label: t("Volume contratado (GMV)", "Booked volume (GMV)"), value: formatBRL(Number(k.gmv)), hint: t("declarado nas propostas; não processado pela Planfest", "stated in proposals; not processed by Planfest") },
        { label: t("Receita da plataforma", "Platform revenue"), value: formatBRL(Math.round(Number(k.gmv) * commission)), hint: commission ? t(`comissão ${commission * 100}%`, `${commission * 100}% commission`) : t("monetização desligada na fase de lançamento", "monetization off during launch") },
        { label: t("Custo de IA acumulado", "Accumulated AI cost"), value: (lang === "en" ? usdEn : usd).format(Number(k.ai_cost_micro) / 1e6) },
      ],
    },
    {
      title: t("Moderação", "Moderation"),
      items: [
        { label: t("Avaliações pendentes", "Pending reviews"), value: String(k.reviews_pending) },
        { label: t("Reclamações abertas", "Open complaints"), value: String(k.complaints_open) },
      ],
    },
  ];

  const queue = [
    { href: "/admin/fornecedores?aba=aprovar", icon: BadgeCheck, n: Number(k.providers_pending), label: pl(k.providers_pending, ["fornecedor aguardando aprovação", "fornecedores aguardando aprovação"], ["vendor waiting for approval", "vendors waiting for approval"]), tone: "pitanga" as const },
    { href: "/admin/avaliacoes", icon: Star, n: Number(k.reviews_pending), label: pl(k.reviews_pending, ["avaliação para moderar", "avaliações para moderar"], ["review to moderate", "reviews to moderate"]), tone: "maracuja" as const },
    { href: "/admin/usuarios", icon: MessageSquareWarning, n: Number(k.complaints_open), label: pl(k.complaints_open, ["reclamação aberta", "reclamações abertas"], ["open complaint", "open complaints"]), tone: "pitanga" as const },
    { href: "/admin/solicitacoes?aba=contratacoes&status=PENDING_CONFIRMATION", icon: CalendarClock, n: Number(k.reservations), label: pl(k.reservations, ["reserva aguardando o fornecedor", "reservas aguardando o fornecedor"], ["reservation waiting for the vendor", "reservations waiting for the vendor"]), tone: "maracuja" as const },
  ];
  const pendingTotal = queue.reduce((a, q) => a + q.n, 0);
  // `pl` já devolve "N rótulo": o número vai em destaque, então tiramos o prefixo
  const strip = (txt: string) => txt.replace(/^\S+\s/, "");

  return (
    <div className="flex flex-col">
      <Flash ok={sp.ok} erro={sp.erro} />
      <PageTitle
        title={t("Indicadores do marketplace", "Marketplace metrics")}
        subtitle={real ? t("Sem dados de demonstração: só usuários, fornecedores e pedidos reais.", "Without demo data: only real users, vendors and requests.") : t("Inclui dados de demonstração (contas e fornecedores marcados como demo).", "Includes demo data (accounts and vendors flagged as demo).")}
        actions={
          <div className="flex items-center gap-1 rounded-full bg-surface p-1 text-sm max-md:w-full max-md:[&_a]:flex-1 max-md:[&_a]:text-center" role="group" aria-label={t("Dados de demonstração", "Demo data")}>
            <Link href="/admin" aria-current={!real ? "true" : undefined} className={`rounded-full px-3 py-1.5 font-semibold ${!real ? "bg-ink text-white" : "text-ink-soft hover:text-ink"}`}>{t("Com dados demo", "With demo data")}</Link>
            <Link href="/admin?demo=0" aria-current={real ? "true" : undefined} className={`rounded-full px-3 py-1.5 font-semibold ${real ? "bg-ink text-white" : "text-ink-soft hover:text-ink"}`}>{t("Só dados reais", "Real data only")}</Link>
          </div>
        }
      />
      {/* Fila de trabalho: o que precisa de uma decisão do admin agora */}
      <section className="mb-6 md:mb-8" aria-labelledby="fila-title">
        <h2 id="fila-title" className="text-xl font-bold">
          {t("Fila de trabalho", "Work queue")}{" "}
          {pendingTotal > 0 && <span className="rounded-full bg-pitanga px-2 align-middle text-sm text-white">{pendingTotal}</span>}
        </h2>
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line md:grid md:grid-cols-2 md:divide-y-0 md:[&>li:nth-child(n+3)]:border-t md:[&>li:nth-child(odd)]:border-r md:[&>li]:border-line">
          {queue.map((q) => (
            <TodoRow key={q.href} href={q.href} icon={q.icon} count={q.n} label={strip(q.label)} tone={q.tone} />
          ))}
        </ul>
      </section>

      <Panel className="mb-8 max-md:order-last max-md:mb-0 max-md:mt-8">
        <h2 className="text-xl font-bold">{t("Assistente de IA", "AI assistant")}</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {t(
            "Quantas mensagens cada cliente pode enviar à assistente, somando todas as conversas. Menos mensagens = menor custo de IA. Administradores não têm limite. Use 0 para desligar a IA para clientes.",
            "How many messages each customer can send to the assistant, across all conversations. Fewer messages = lower AI cost. Admins have no limit. Use 0 to turn the AI off for customers.",
          )}
        </p>
        <form action={aiLimitAction} className="mt-3 flex items-end gap-3">
          <div className="space-y-1.5">
            <label htmlFor="ai-limit" className="block text-sm font-semibold">{t("Mensagens por cliente", "Messages per customer")}</label>
            <Input id="ai-limit" name="limit" type="number" min={0} max={100} defaultValue={aiLimit} className="w-32" required />
          </div>
          <Button size="sm" variant="dark">{t("Salvar limite", "Save limit")}</Button>
        </form>
        <Link href="/admin/ia" className="mt-3 inline-block text-sm font-semibold text-pitanga">{t("Ver custos, uso e avaliações da IA →", "See AI costs, usage and ratings →")}</Link>
      </Panel>
      <div className="space-y-6 md:space-y-8">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-xl font-bold">{s.title}</h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
              {s.items.map((i) => (
                <div key={i.label} className="rounded-2xl border border-line p-3.5 sm:p-4">
                  <p className="font-display text-3xl font-bold max-sm:break-words max-sm:text-2xl">{i.value}</p>
                  <p className="text-sm font-medium max-sm:text-[0.8rem] max-sm:leading-snug">{i.label}</p>
                  {i.hint && <p className="mt-0.5 text-xs text-ink-soft">{i.hint}</p>}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
