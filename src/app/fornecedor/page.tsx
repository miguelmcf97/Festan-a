import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { BellRing, CalendarDays, ChevronRight, Eye, Inbox, MessagesSquare, PencilLine } from "lucide-react";
import { QuickAction, ScrollTabs } from "@/components/mobile-ui";
import { QuoteStatus } from "@/components/status";
import { Alert, Badge, EmptyState, LinkButton, PageTitle, Stars } from "@/components/ui";
import { eventDateLabel, eventTypeLabel, formatBRL, formatDate, formatDateTime, locationLabel } from "@/lib/format";
import { bookingDeadline } from "@/lib/quote-rules";
import { categoryName } from "@/lib/i18n";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { quoteRequests } from "@/server/db/schema";
import { getT } from "@/server/i18n";
import { addDays, providerAgenda, summarize, todayRio } from "@/server/services/agenda";
import { myProvider } from "@/server/services/providers";
import { needsCompletion } from "@/server/services/provider-profile";
import { unreadForProvider } from "@/server/services/admin-messages";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Painel do fornecedor", "Vendor dashboard") };
}

const TABS = [
  { key: "abertas", pt: "Abertas", en: "Open", statuses: ["NEW", "IN_REVIEW", "AWAITING_INFO", "QUOTED"] },
  { key: "reservas", pt: "Reservas e contratações", en: "Reservations and bookings", statuses: ["PROPOSAL_ACCEPTED", "BOOKED"] },
  { key: "encerradas", pt: "Encerradas", en: "Closed", statuses: ["COMPLETED", "CANCELLED", "DECLINED"] },
];

export default async function ProviderDashboard({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const user = await requireUser(["PROVIDER"], "/fornecedor");
  const prov = await myProvider(user.id);
  // Cadastro sem endereço/CEP ou sem cidades atendidas → completar primeiro (o perfil continua no catálogo)
  if (prov && (await needsCompletion(prov))) redirect("/fornecedor/perfil?completar=1#completar");
  const { lang, t } = await getT();
  if (!prov)
    return (
      <div className="mx-auto max-w-3xl px-4 pt-10">
        <EmptyState
          title={t("Você ainda não cadastrou sua empresa", "You have not registered your business yet")}
          body={t("Complete o cadastro para começar a receber pedidos.", "Complete your sign-up to start receiving requests.")}
          action={<LinkButton href="/seja-fornecedor">{t("Cadastrar empresa", "Register business")}</LinkButton>}
        />
      </div>
    );
  const { aba = "abertas" } = await searchParams;
  const today = todayRio();
  const [all, next30] = await Promise.all([
    db.query.quoteRequests.findMany({
      where: eq(quoteRequests.providerId, prov.id),
      with: { event: { with: { location: true } }, category: true, consumer: { columns: { name: true } }, proposals: { with: { booking: true } } },
      orderBy: desc(quoteRequests.createdAt),
    }),
    providerAgenda(prov.id, today, addDays(today, 29)),
  ]);
  const agenda = summarize(next30);
  const unreadTeam = await unreadForProvider(prov.id);
  const nextClosed = next30.filter((d) => d.state === "CLOSED" || d.state === "RESERVED").slice(0, 3);
  const tab = TABS.find((x) => x.key === aba) ?? TABS[0];
  const list = all.filter((q) => tab.statuses.includes(q.status));

  const last30 = all.filter((q) => Date.now() - q.createdAt.getTime() < 30 * 86_400_000);
  const responded = last30.filter((q) => q.firstResponseAt).length;
  const booked = all.filter((q) => ["BOOKED", "COMPLETED"].includes(q.status));
  const bookedValue = booked.reduce((s, q) => s + (q.proposals.find((p) => p.status === "ACCEPTED")?.amount ?? 0), 0);
  const quoted = all.filter((q) => q.proposals.length > 0).length;
  // Pendências: reservas que o fornecedor precisa confirmar (com prazo) e pedidos novos sem resposta
  const toConfirm = all.flatMap((q) => {
    const b = q.proposals.find((p) => p.booking?.status === "PENDING_CONFIRMATION")?.booking;
    return b ? [{ q, deadline: bookingDeadline(b) }] : [];
  });
  const fresh = all.filter((q) => q.status === "NEW");
  const kpis = [
    { label: t("Solicitações (30 dias)", "Requests (30 days)"), value: String(last30.length) },
    { label: t("Taxa de resposta (30 dias)", "Response rate (30 days)"), value: last30.length ? `${Math.round((responded / last30.length) * 100)}%` : "—" },
    { label: t("Conversão proposta → contratação", "Proposal → booking conversion"), value: quoted ? `${Math.round((booked.length / quoted) * 100)}%` : "—" },
    { label: t("Contratado pela Planfest", "Booked through Planfest"), value: formatBRL(bookedValue) },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 md:pt-8">
      <PageTitle
        title={prov.tradeName}
        subtitle={prov.categories.map((c) => categoryName(c.category, lang)).join(", ")}
        actions={
          <div className="hidden flex-wrap gap-2 md:flex">
            <LinkButton href={`/fornecedores/${prov.slug}`} variant="outline" size="sm">{t("Ver perfil público", "View public profile")}</LinkButton>
            <LinkButton href="/fornecedor/agenda" variant="outline" size="sm"><CalendarDays className="size-4" aria-hidden /> {t("Agenda", "Calendar")}</LinkButton>
            <LinkButton href="/fornecedor/mensagens" variant="outline" size="sm"><MessagesSquare className="size-4" aria-hidden /> {t("Equipe Planfest", "Planfest team")}</LinkButton>
            <LinkButton href="/fornecedor/perfil" variant="dark" size="sm">{t("Editar perfil e serviços", "Edit profile and services")}</LinkButton>
          </div>
        }
      />
      {unreadTeam > 0 && (
        <Link href="/fornecedor/mensagens" className="mb-4 flex items-center gap-3 rounded-2xl border border-pitanga bg-pitanga-soft p-4 text-pitanga-dark hover:bg-white">
          <MessagesSquare className="size-5 shrink-0" aria-hidden />
          <span className="flex-1 font-semibold">{t(`A equipe Planfest enviou ${unreadTeam === 1 ? "uma mensagem" : `${unreadTeam} mensagens`} sobre o seu cadastro.`, `The Planfest team sent you ${unreadTeam === 1 ? "a message" : `${unreadTeam} messages`} about your profile.`)}</span>
          <span className="text-sm font-semibold underline">{t("Ler e responder", "Read and reply")}</span>
        </Link>
      )}
      {prov.status === "PENDING_REVIEW" && (
        <div className="mb-6">
          <Alert tone="warn">{t("Seu cadastro está em análise pela equipe Planfest. Assim que for aprovado, seu perfil aparece no catálogo e nas recomendações da IA.", "Your sign-up is being reviewed by the Planfest team. Once approved, your profile shows up in the catalog and in the AI's recommendations.")}</Alert>
        </div>
      )}
      {prov.status === "REJECTED" && (
        <div className="mb-6"><Alert tone="error">{t("Seu cadastro não foi aprovado. Revise os dados do perfil e fale com o suporte.", "Your sign-up was not approved. Review your profile details and contact support.")}</Alert></div>
      )}

      {/* Celular: primeiro o que precisa de resposta, depois atalhos */}
      {(toConfirm.length > 0 || fresh.length > 0) && (
        <section className="mb-5 md:hidden" aria-labelledby="todo-title">
          <h2 id="todo-title" className="mb-2 text-lg font-bold">{t("Precisa de você", "Needs your attention")}</h2>
          <ul className="space-y-2">
            {toConfirm.map(({ q, deadline }) => {
              const late = deadline.getTime() < Date.now();
              return (
                <li key={q.id}>
                  <Link href={`/fornecedor/oportunidades/${q.id}`} className={`flex items-center gap-3 rounded-2xl p-3.5 ${late ? "bg-pitanga-soft" : "bg-maracuja-soft"}`}>
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white"><BellRing className={`size-5 ${late ? "text-pitanga" : "text-[#7a5300]"}`} aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{t("Confirmar contratação", "Confirm booking")}</span>
                      <span className="block truncate text-sm text-ink-soft">
                        {eventTypeLabel(q.event.type, lang)} · {late ? t("prazo vencido", "deadline passed") : `${t("até", "by")} ${formatDateTime(deadline, lang)}`}
                      </span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
                  </Link>
                </li>
              );
            })}
            {fresh.length > 0 && (
              <li>
                <Link href={fresh.length === 1 ? `/fornecedor/oportunidades/${fresh[0].id}` : "/fornecedor?aba=abertas#pedidos"} className="flex items-center gap-3 rounded-2xl bg-ink p-3.5 text-white">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15"><Inbox className="size-5" aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{t(`${fresh.length} ${fresh.length === 1 ? "pedido novo" : "pedidos novos"} de orçamento`, `${fresh.length} new quote ${fresh.length === 1 ? "request" : "requests"}`)}</span>
                    <span className="block text-sm text-white/80">{t("Responder rápido melhora sua posição", "Replying fast improves your ranking")}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0" aria-hidden />
                </Link>
              </li>
            )}
          </ul>
        </section>
      )}
      <div className="mb-5 grid grid-cols-3 gap-2 md:hidden">
        <QuickAction href="/fornecedor/agenda" icon={CalendarDays} label={t("Agenda", "Calendar")} hint={t(`${agenda.available} livres`, `${agenda.available} open`)} />
        <QuickAction href="/fornecedor/perfil" icon={PencilLine} label={t("Editar perfil", "Edit profile")} hint={t("e serviços", "and services")} />
        <QuickAction href={`/fornecedores/${prov.slug}`} icon={Eye} label={t("Perfil público", "Public profile")} hint={t("como o cliente vê", "as customers see it")} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl bg-surface p-3.5 md:p-4">
            <p className="font-display text-3xl font-bold max-md:text-2xl">{k.value}</p>
            <p className="text-sm text-ink-soft max-md:text-[0.8rem] max-md:leading-snug">{k.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
        <Stars value={prov.avgRating} count={prov.reviewCount} />
        <Badge tone={prov.verification === "VERIFIED" ? "green" : "neutral"}>{prov.verification === "VERIFIED" ? t("Verificado", "Verified") : t("Não verificado", "Not verified")}</Badge>
      </div>

      <Link href="/fornecedor/agenda" className="mt-6 hidden flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-line p-4 hover:border-ink md:flex">
        <span className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-pitanga-soft text-pitanga"><CalendarDays className="size-5" aria-hidden /></span>
          <span>
            <span className="block font-bold">{t("Agenda dos próximos 30 dias", "Next 30 days")}</span>
            <span className="block text-sm text-ink-soft">
              {nextClosed.length
                ? `${t("Próximas datas fechadas", "Next booked dates")}: ${nextClosed.map((d) => formatDate(d.date, lang)).join(" · ")}`
                : t("Nenhuma data fechada no período.", "No booked dates in this period.")}
            </span>
          </span>
        </span>
        <span className="ml-auto flex gap-5 text-sm">
          <span><strong className="block font-display text-2xl">{agenda.available}</strong>{t("livres", "open")}</span>
          <span><strong className="block font-display text-2xl text-folha">{agenda.closed}</strong>{t("fechadas", "booked")}</span>
          <span><strong className="block font-display text-2xl">{agenda.reserved + agenda.requested}</strong>{t("com pedido", "requested")}</span>
          <span><strong className="block font-display text-2xl text-ink-soft">{agenda.blocked}</strong>{t("bloqueadas", "blocked")}</span>
        </span>
      </Link>

      <div id="pedidos" className="mt-6 scroll-mt-[calc(var(--header-h)+1rem)] md:mt-8">
        <h2 className="mb-1 text-lg font-bold md:sr-only">{t("Pedidos de orçamento", "Quote requests")}</h2>
        <ScrollTabs
          label={t("Filtrar oportunidades", "Filter opportunities")}
          items={TABS.map((x) => ({
            href: `/fornecedor?aba=${x.key}`,
            label: t(x.pt, x.en),
            count: all.filter((q) => x.statuses.includes(q.status)).length,
            alert: x.key === "abertas",
            active: x.key === tab.key,
          }))}
        />
      </div>

      {list.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={t("Nada por aqui", "Nothing here")}
            body={
              tab.key === "abertas"
                ? t("Novas solicitações aparecem aqui e você recebe uma notificação. Mantenha perfil, preços e agenda atualizados para aparecer nas recomendações.", "New requests show up here and you get a notification. Keep your profile, prices and calendar up to date to appear in recommendations.")
                : t("Sem itens nesta aba.", "No items in this tab.")
            }
          />
        </div>
      ) : (
        <ul className="mt-3 space-y-2 md:mt-4 md:space-y-0 md:divide-y md:divide-line md:rounded-2xl md:border md:border-line">
          {list.map((q) => (
            <li key={q.id} className="rounded-2xl border border-line md:rounded-none md:border-0">
              <Link href={`/fornecedor/oportunidades/${q.id}`} className="flex flex-col gap-2 p-4 hover:bg-surface md:flex-row md:flex-wrap md:items-center md:gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{eventTypeLabel(q.event.type, lang)} · {q.event.guests ?? "?"} {t("convidados", "guests")}</p>
                  <p className="text-sm text-ink-soft">
                    {categoryName(q.category, lang)} · {eventDateLabel(q.event, lang)} · {locationLabel(q.event.location) ?? t("local a definir", "location to be defined")} · {q.consumer.name.split(" ")[0]}
                    {q.budget != null && ` · ${t("verba", "budget")} ${formatBRL(q.budget)}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 md:contents">
                  {(() => {
                    const b = q.proposals.find((p) => p.booking?.status === "PENDING_CONFIRMATION")?.booking;
                    if (!b) return null;
                    const dl = bookingDeadline(b);
                    const late = dl.getTime() < Date.now();
                    return <Badge tone={late ? "red" : "yellow"}>{late ? t("Prazo de confirmação vencido", "Confirmation overdue") : `${t("Confirmar até", "Confirm by")} ${formatDateTime(dl, lang)}`}</Badge>;
                  })()}
                  {q.viaAi && <Badge>{t("via IA", "via AI")}</Badge>}
                  <QuoteStatus status={q.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
