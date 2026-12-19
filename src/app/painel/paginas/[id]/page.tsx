import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { Eye, Gift, MailOpen, MessageSquareHeart, Users } from "lucide-react";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { InviteShare, SitePhotoUploader } from "@/components/event-site/host-tools";
import { BackLink, ScrollTabs } from "@/components/mobile-ui";
import { StatefulForm } from "@/components/stateful-form";
import { Flash } from "@/components/status";
import { Alert, Badge, Button, EmptyState, Field, Input, LinkButton, Panel, Textarea } from "@/components/ui";
import { formatBRL, formatDate, formatDateTime } from "@/lib/format";
import type { Lang, T } from "@/lib/i18n";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { eventGifts, eventGuests, eventSiteMedia, eventSites, giftContributions } from "@/server/db/schema";
import { appBaseUrl } from "@/server/email";
import { getT } from "@/server/i18n";
import { SITE_LIMITS, siteStats, THEMES, type ThemeKey } from "@/server/services/event-sites";
import {
  addGiftAction, addGuestsAction, contributionAction, coverPhotoAction, deleteSiteAction, giftSettingsAction, publishAction, removeGiftAction,
  removeGuestAction, removeSitePhotoAction, resetGuestLinkAction, updateGuestAction, updateSiteAction,
} from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Página do evento", "Event page") };
}

type Tab = "painel" | "pagina" | "convidados" | "presentes";
type Site = typeof eventSites.$inferSelect;

export default async function SiteEditor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string; ok?: string; erro?: string; filtro?: string }> }) {
  const user = await requireUser(["CONSUMER"], "/painel/paginas");
  const { id } = await params;
  const sp = await searchParams;
  const { lang, t } = await getT();
  const site = await db.query.eventSites.findFirst({ where: and(eq(eventSites.id, id), eq(eventSites.ownerId, user.id)) });
  if (!site) notFound();
  const tab: Tab = (["painel", "pagina", "convidados", "presentes"] as const).find((x) => x === sp.aba) ?? "painel";
  const stats = await siteStats(site.id);

  return (
    <div className="mx-auto max-w-5xl px-4 pt-5 md:pt-8">
      <div className="hidden md:block"><BackLink href="/painel/paginas">{t("Páginas de evento", "Event pages")}</BackLink></div>
      <div className="flex flex-wrap items-start justify-between gap-3 md:mt-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[1.6rem] font-bold md:text-3xl">{site.title}</h1>
            <Badge tone={site.status === "PUBLISHED" ? "green" : "neutral"}>{site.status === "PUBLISHED" ? t("Publicada", "Published") : t("Rascunho", "Draft")}</Badge>
          </div>
          <p className="text-sm text-ink-soft">{formatDate(site.date, lang)}{site.venueName ? ` · ${site.venueName}` : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <LinkButton href={`/painel/paginas/${site.id}/previa`} variant="outline" size="sm"><Eye className="size-4" aria-hidden /> {t("Ver como convidado", "View as guest")}</LinkButton>
          <form action={publishAction}>
            <input type="hidden" name="siteId" value={site.id} />
            <input type="hidden" name="publish" value={site.status === "PUBLISHED" ? "0" : "1"} />
            <Button size="sm" variant={site.status === "PUBLISHED" ? "ghost" : "primary"}>{site.status === "PUBLISHED" ? t("Voltar para rascunho", "Back to draft") : t("Publicar página", "Publish page")}</Button>
          </form>
        </div>
      </div>
      <div className="mt-3"><Flash ok={sp.ok} erro={sp.erro} /></div>

      <ScrollTabs
        className="mt-4"
        label={t("Seções da página do evento", "Event page sections")}
        items={[
          { href: `/painel/paginas/${site.id}`, label: t("Painel", "Overview"), active: tab === "painel" },
          { href: `/painel/paginas/${site.id}?aba=pagina`, label: t("Página", "Page"), active: tab === "pagina" },
          { href: `/painel/paginas/${site.id}?aba=convidados`, label: t("Convidados", "Guests"), count: stats.invites, active: tab === "convidados" },
          { href: `/painel/paginas/${site.id}?aba=presentes`, label: t("Presentes", "Gifts"), count: stats.count, active: tab === "presentes" },
        ]}
      />
      <div className="mt-5">
        {tab === "painel" && <Overview site={site} stats={stats} lang={lang} t={t} />}
        {tab === "pagina" && <PageTab site={site} t={t} />}
        {tab === "convidados" && <GuestsTab site={site} filter={sp.filtro} lang={lang} t={t} />}
        {tab === "presentes" && <GiftsTab site={site} stats={stats} lang={lang} t={t} />}
      </div>
    </div>
  );
}

type Stats = Awaited<ReturnType<typeof siteStats>>;

async function Overview({ site, stats, lang, t }: { site: Site; stats: Stats; lang: Lang; t: T }) {
  const [messages, gifts] = await Promise.all([
    db.query.eventGuests.findMany({ where: and(eq(eventGuests.siteId, site.id)), orderBy: desc(eventGuests.respondedAt), columns: { name: true, message: true, rsvp: true, respondedAt: true }, limit: 50 }),
    db.query.giftContributions.findMany({ where: eq(giftContributions.siteId, site.id), with: { gift: { columns: { name: true } } }, orderBy: desc(giftContributions.createdAt), limit: 5 }),
  ]);
  const withMsg = messages.filter((m) => m.message).slice(0, 6);
  const cards = [
    { icon: MailOpen, label: t("Convites abertos", "Invitations opened"), value: `${stats.opened}/${stats.invites}` },
    { icon: Users, label: t("Pessoas confirmadas", "People confirmed"), value: String(stats.people), hint: t(`Convites: ${stats.yes} sim · ${stats.no} não · ${stats.pending} sem resposta`, `Invitations: ${stats.yes} yes · ${stats.no} no · ${stats.pending} no answer`) },
    { icon: Gift, label: t("Presentes confirmados por você", "Gifts you confirmed"), value: formatBRL(stats.confirmed), hint: stats.declared ? t(`+ ${formatBRL(stats.declared)} informados pelos convidados, a conferir`, `+ ${formatBRL(stats.declared)} reported by guests, to check`) : undefined },
    { icon: MessageSquareHeart, label: t("Mensagens recebidas", "Messages received"), value: String(stats.messages) },
  ];
  return (
    <div className="space-y-6">
      {site.status === "DRAFT" && (
        <Alert tone="info">
          {t("A página está em rascunho: os links dos convidados ainda não abrem. Complete a página, cadastre os convidados e clique em Publicar página.", "The page is a draft: guest links don't open yet. Fill in the page, add guests and click Publish page.")}
        </Alert>
      )}
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <li key={c.label} className="rounded-2xl border border-line p-4">
            <c.icon className="size-5 text-pitanga" aria-hidden />
            <p className="mt-2 font-display text-2xl font-bold">{c.value}</p>
            <p className="text-sm font-semibold">{c.label}</p>
            {c.hint && <p className="mt-0.5 text-xs text-ink-soft">{c.hint}</p>}
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-soft">
        {t(
          "Os presentes em dinheiro vão por Pix direto para a sua conta. A Planfest não recebe, não repassa e não cobra nada sobre eles; os valores aqui são os informados pelos convidados e os que você confirmou no seu extrato.",
          "Cash gifts go by Pix straight to your account. Planfest neither receives, forwards nor charges anything on them; the amounts here are those reported by guests and those you confirmed in your statement.",
        )}
      </p>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <h2 className="font-bold">{t("Mensagens dos convidados", "Messages from guests")}</h2>
          {withMsg.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">{t("As mensagens enviadas junto com a confirmação aparecem aqui.", "Messages sent with the RSVP show up here.")}</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {withMsg.map((m, i) => (
                <li key={i} className="rounded-xl bg-surface p-3 text-sm">
                  <p className="whitespace-pre-line">“{m.message}”</p>
                  <p className="mt-1 text-xs text-ink-soft">{m.name}{m.respondedAt ? ` · ${formatDateTime(m.respondedAt, lang)}` : ""}</p>
                </li>
              ))}
            </ul>
          )}
          {stats.messages > withMsg.length && <Link href={`/painel/paginas/${site.id}?aba=convidados&filtro=mensagem`} className="mt-3 inline-block text-sm font-semibold underline">{t("Ver todas", "See all")}</Link>}
        </Panel>
        <Panel>
          <h2 className="font-bold">{t("Últimos presentes", "Latest gifts")}</h2>
          {gifts.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">{t("Quando um convidado avisar que fez o Pix, aparece aqui para você conferir.", "When a guest reports a Pix, it shows up here for you to check.")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-line text-sm">
              {gifts.map((g) => (
                <li key={g.id} className="flex items-center justify-between gap-3 py-2">
                  <span><span className="font-semibold">{g.guestName}</span><span className="block text-xs text-ink-soft">{g.gift?.name ?? t("Valor livre", "Any amount")}</span></span>
                  <span className="text-right"><span className="font-semibold">{formatBRL(g.amount)}</span><span className="block"><ContributionBadge status={g.status} t={t} /></span></span>
                </li>
              ))}
            </ul>
          )}
          <Link href={`/painel/paginas/${site.id}?aba=presentes`} className="mt-3 inline-block text-sm font-semibold underline">{t("Conferir presentes", "Check gifts")}</Link>
        </Panel>
      </div>
    </div>
  );
}

function ContributionBadge({ status, t }: { status: "DECLARED" | "CONFIRMED" | "CANCELLED"; t: T }) {
  return status === "CONFIRMED" ? <Badge tone="green">{t("Confirmado", "Confirmed")}</Badge> : status === "CANCELLED" ? <Badge tone="neutral">{t("Desconsiderado", "Dismissed")}</Badge> : <Badge tone="yellow">{t("A conferir", "To check")}</Badge>;
}

async function PageTab({ site, t }: { site: Site; t: T }) {
  const photos = await db.select({ id: eventSiteMedia.id }).from(eventSiteMedia).where(eq(eventSiteMedia.siteId, site.id)).orderBy(asc(eventSiteMedia.sortOrder));
  return (
    <div className="space-y-6">
      <Panel>
        <h2 className="text-xl font-bold">{t("Informações da festa", "Party details")}</h2>
        <StatefulForm action={updateSiteAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="siteId" value={site.id} />
          <Field label={t("Nome da página", "Page name")} htmlFor="ti"><Input id="ti" name="title" defaultValue={site.title} required maxLength={80} /></Field>
          <Field label={t("Anfitriões", "Hosts")} htmlFor="ho" hint={t("Ex.: Ana e Pedro", "E.g. Ana and Pedro")}><Input id="ho" name="hosts" defaultValue={site.hosts ?? ""} maxLength={80} /></Field>
          <Field label={t("Data", "Date")} htmlFor="da"><Input id="da" name="date" type="date" defaultValue={site.date ?? ""} /></Field>
          <Field label={t("Horário", "Time")} htmlFor="hr"><Input id="hr" name="time" type="time" defaultValue={site.time ?? ""} /></Field>
          <Field label={t("Nome do local", "Venue name")} htmlFor="vn"><Input id="vn" name="venueName" defaultValue={site.venueName ?? ""} maxLength={80} /></Field>
          <Field label={t("Endereço do local", "Venue address")} htmlFor="va" hint={t("Aparece com o botão Ver no mapa.", "Shown with a See on the map button.")}><Input id="va" name="venueAddress" defaultValue={site.venueAddress ?? ""} maxLength={160} /></Field>
          <Field label={t("Traje (opcional)", "Dress code (optional)")} htmlFor="dc"><Input id="dc" name="dressCode" defaultValue={site.dressCode ?? ""} maxLength={80} /></Field>
          <Field label={t("Confirmar presença até (opcional)", "RSVP by (optional)")} htmlFor="rd"><Input id="rd" name="rsvpDeadline" type="date" defaultValue={site.rsvpDeadline ?? ""} /></Field>
          <div className="sm:col-span-2">
            <Field label={t("História ou recado de boas-vindas", "Story or welcome note")} htmlFor="hi"><Textarea id="hi" name="story" rows={6} maxLength={3000} defaultValue={site.story ?? ""} /></Field>
          </div>
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-semibold">{t("Cores da página", "Page colors")}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(THEMES) as ThemeKey[]).map((k) => (
                <label key={k} className="cursor-pointer">
                  <input type="radio" name="theme" value={k} defaultChecked={site.theme === k} className="peer sr-only" />
                  <span className="flex min-h-11 items-center gap-2 rounded-full border-2 border-line px-3 text-sm font-semibold peer-checked:border-ink peer-focus-visible:ring-2 peer-focus-visible:ring-ink">
                    <span className="size-5 rounded-full ring-1 ring-black/10" style={{ background: `linear-gradient(135deg, ${THEMES[k].bg} 50%, ${THEMES[k].accent} 50%)` }} aria-hidden />
                    {t(THEMES[k].pt, THEMES[k].en)}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="sm:col-span-2"><Button type="submit">{t("Salvar página", "Save page")}</Button></div>
        </StatefulForm>
      </Panel>

      <Panel>
        <h2 className="text-xl font-bold">{t("Fotos", "Photos")}</h2>
        <p className="text-sm text-ink-soft">{t(`Até ${SITE_LIMITS.photos} fotos. A primeira vira a capa. Só quem tem o link do convite vê.`, `Up to ${SITE_LIMITS.photos} photos. The first one is the cover. Only people with an invite link can see them.`)}</p>
        <ul className="mt-3 flex flex-wrap gap-3">
          {photos.map((p, i) => (
            <li key={p.id} className="w-28">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/paginas/midia/${p.id}`} alt={t(`Foto ${i + 1}`, `Photo ${i + 1}`)} className="size-28 rounded-xl border border-line object-cover" />
              <div className="mt-1 flex flex-wrap gap-x-2 text-xs">
                {i === 0 ? (
                  <span className="font-semibold">{t("Capa", "Cover")}</span>
                ) : (
                  <form action={coverPhotoAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="mediaId" value={p.id} /><button className="min-h-8 font-semibold underline">{t("Usar como capa", "Make cover")}</button></form>
                )}
                <form action={removeSitePhotoAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="mediaId" value={p.id} /><button className="min-h-8 font-semibold text-pitanga-dark underline" aria-label={t(`Remover foto ${i + 1}`, `Remove photo ${i + 1}`)}>{t("Remover", "Remove")}</button></form>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3"><SitePhotoUploader siteId={site.id} disabled={photos.length >= SITE_LIMITS.photos} /></div>
      </Panel>

      <Panel>
        <h2 className="font-bold">{t("Apagar página", "Delete page")}</h2>
        <p className="text-sm text-ink-soft">{t("Apaga a página, os convites, as respostas, os presentes informados e as fotos. Não dá para desfazer.", "Deletes the page, invitations, answers, reported gifts and photos. This cannot be undone.")}</p>
        <form action={deleteSiteAction} className="mt-3 flex flex-col items-start gap-2">
          <input type="hidden" name="siteId" value={site.id} />
          <ConfirmSubmit name="confirm" label={t("Entendo que isso apaga tudo desta página", "I understand this deletes everything on this page")} button={t("Apagar página", "Delete page")} />
        </form>
      </Panel>
    </div>
  );
}

async function GuestsTab({ site, filter, lang, t }: { site: Site; filter?: string; lang: Lang; t: T }) {
  const guests = await db.query.eventGuests.findMany({ where: eq(eventGuests.siteId, site.id), orderBy: [asc(eventGuests.groupName), asc(eventGuests.name)] });
  const base = await appBaseUrl();
  const filters = [
    { key: "", pt: "Todos", en: "All", match: () => true },
    { key: "sim", pt: "Vão", en: "Coming", match: (g: (typeof guests)[number]) => g.rsvp === "YES" },
    { key: "nao", pt: "Não vão", en: "Not coming", match: (g: (typeof guests)[number]) => g.rsvp === "NO" },
    { key: "pendente", pt: "Sem resposta", en: "No answer", match: (g: (typeof guests)[number]) => g.rsvp === "PENDING" },
    { key: "mensagem", pt: "Com mensagem", en: "With message", match: (g: (typeof guests)[number]) => Boolean(g.message) },
  ];
  const f = filters.find((x) => x.key === (filter ?? "")) ?? filters[0];
  const list = guests.filter(f.match);
  const inviteText = (name: string) =>
    `${t(`Olá, ${name.split(" ")[0]}! Você está convidado(a) para ${site.title}`, `Hi ${name.split(" ")[0]}! You're invited to ${site.title}`)}${site.date ? ` (${formatDate(site.date, lang)})` : ""}. ${t("Veja os detalhes e confirme presença:", "See the details and RSVP:")}`;

  return (
    <div className="space-y-6">
      {site.status === "DRAFT" && guests.length > 0 && (
        <Alert tone="warn">{t("Publique a página antes de enviar os links: em rascunho eles não abrem.", "Publish the page before sending the links: they don't open while it's a draft.")}</Alert>
      )}
      <Panel>
        <h2 className="text-xl font-bold">{t("Adicionar convidados", "Add guests")}</h2>
        <p className="text-sm text-ink-soft">
          {t(
            "Um convite por linha (pessoa ou família). Para liberar acompanhantes e agrupar, use ponto e vírgula: Nome; acompanhantes; grupo.",
            "One invitation per line (person or family). To allow plus-ones and group them, use semicolons: Name; plus-ones; group.",
          )}
        </p>
        <StatefulForm action={addGuestsAction} className="mt-3 space-y-3">
          <input type="hidden" name="siteId" value={site.id} />
          <label htmlFor="gl" className="sr-only">{t("Lista de convidados", "Guest list")}</label>
          <Textarea id="gl" name="guests" rows={5} required placeholder={t("Ana Souza; 1; Amigos\nFamília Lima; 3; Família\nCarlos", "Ana Souza; 1; Friends\nLima family; 3; Family\nCarlos")} />
          <Button type="submit">{t("Criar convites", "Create invitations")}</Button>
        </StatefulForm>
        <p className="mt-3 text-xs text-ink-soft">{t("Cada convite tem um link pessoal. Você envia pelo WhatsApp ou como preferir; a Planfest não envia mensagens aos seus convidados.", "Each invitation has a personal link. You send it via WhatsApp or however you like; Planfest doesn't message your guests.")}</p>
      </Panel>

      {guests.length === 0 ? (
        <EmptyState title={t("Nenhum convidado ainda", "No guests yet")} body={t("Cole sua lista acima para criar os convites pessoais.", "Paste your list above to create the personal invitations.")} />
      ) : (
        <section aria-labelledby="lista-convidados">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="lista-convidados" className="text-xl font-bold">{t(`Convidados (${guests.length})`, `Guests (${guests.length})`)}</h2>
            <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0" role="group" aria-label={t("Filtrar convidados", "Filter guests")}>
              {filters.map((x) => (
                <Link key={x.key} href={`/painel/paginas/${site.id}?aba=convidados${x.key ? `&filtro=${x.key}` : ""}`} aria-current={x.key === f.key ? "true" : undefined} className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-3 text-sm font-semibold ${x.key === f.key ? "bg-ink text-white" : "bg-surface text-ink-soft hover:text-ink"}`}>
                  {t(x.pt, x.en)} ({guests.filter(x.match).length})
                </Link>
              ))}
            </div>
          </div>
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
            {list.map((g) => (
              <li key={g.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{g.name}{g.groupName && <span className="ml-2 text-xs font-normal text-ink-soft">{g.groupName}</span>}</p>
                    <p className="text-sm text-ink-soft">
                      {g.rsvp === "YES"
                        ? t(`Vai${g.companions ? ` + ${g.companions}` : ""}`, `Coming${g.companions ? ` + ${g.companions}` : ""}`)
                        : g.rsvp === "NO"
                          ? t("Não vai", "Not coming")
                          : g.openedAt
                            ? t("Abriu o convite, sem resposta", "Opened, no answer")
                            : t("Ainda não abriu", "Not opened yet")}
                      {g.maxCompanions > 0 && ` · ${t(`até ${g.maxCompanions} acompanhantes`, `up to ${g.maxCompanions} plus-ones`)}`}
                      {g.companionNames && ` · ${g.companionNames}`}
                    </p>
                    {g.message && <p className="mt-1 whitespace-pre-line rounded-xl bg-surface p-2 text-sm">“{g.message}”</p>}
                  </div>
                  <Badge tone={g.rsvp === "YES" ? "green" : g.rsvp === "NO" ? "neutral" : "yellow"}>{g.rsvp === "YES" ? t("Confirmado", "Confirmed") : g.rsvp === "NO" ? t("Recusou", "Declined") : t("Pendente", "Pending")}</Badge>
                </div>
                <div className="mt-3"><InviteShare link={`${base}/convite/${g.token}`} text={inviteText(g.name)} compact /></div>
                <details className="mt-2 text-sm">
                  <summary className="inline-flex min-h-10 cursor-pointer items-center font-semibold text-ink-soft">{t("Editar convite", "Edit invitation")}</summary>
                  <form action={updateGuestAction} className="mt-2 grid gap-2 sm:grid-cols-[1fr_140px_160px_auto] sm:items-end">
                    <input type="hidden" name="siteId" value={site.id} />
                    <input type="hidden" name="guestId" value={g.id} />
                    <Field label={t("Nome", "Name")} htmlFor={`n-${g.id}`}><Input id={`n-${g.id}`} name="name" defaultValue={g.name} required maxLength={80} /></Field>
                    <Field label={t("Acompanhantes", "Plus-ones")} htmlFor={`c-${g.id}`}><Input id={`c-${g.id}`} name="maxCompanions" type="number" min={0} max={SITE_LIMITS.maxCompanions} defaultValue={g.maxCompanions} /></Field>
                    <Field label={t("Grupo", "Group")} htmlFor={`g-${g.id}`}><Input id={`g-${g.id}`} name="groupName" defaultValue={g.groupName ?? ""} maxLength={40} /></Field>
                    <Button size="sm" variant="dark">{t("Salvar", "Save")}</Button>
                  </form>
                  <div className="mt-2 flex flex-wrap gap-3">
                    <form action={resetGuestLinkAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="guestId" value={g.id} /><button className="min-h-10 font-semibold underline">{t("Trocar link (o atual para de funcionar)", "Replace link (the current one stops working)")}</button></form>
                    <form action={removeGuestAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="guestId" value={g.id} /><button className="min-h-10 font-semibold text-pitanga-dark underline">{t("Remover convite", "Remove invitation")}</button></form>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

async function GiftsTab({ site, stats, lang, t }: { site: Site; stats: Stats; lang: Lang; t: T }) {
  const [gifts, contributions] = await Promise.all([
    db.query.eventGifts.findMany({ where: eq(eventGifts.siteId, site.id), orderBy: asc(eventGifts.sortOrder) }),
    db.query.giftContributions.findMany({ where: eq(giftContributions.siteId, site.id), with: { gift: { columns: { name: true } } }, orderBy: desc(giftContributions.createdAt) }),
  ]);
  const byGift = new Map<string, number>();
  for (const c of contributions) if (c.giftId && c.status !== "CANCELLED") byGift.set(c.giftId, (byGift.get(c.giftId) ?? 0) + c.amount);

  return (
    <div className="space-y-6">
      <Panel>
        <h2 className="text-xl font-bold">{t("Presentes em dinheiro por Pix", "Cash gifts by Pix")}</h2>
        <p className="text-sm text-ink-soft">
          {t(
            "O convidado escolhe um presente, paga com o Pix da sua chave e avisa por aqui. O dinheiro vai direto para você: a Planfest não recebe, não repassa e não cobra taxa.",
            "The guest picks a gift, pays to your Pix key and lets you know here. The money goes straight to you: Planfest neither receives, forwards nor charges a fee.",
          )}
        </p>
        <StatefulForm action={giftSettingsAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="siteId" value={site.id} />
          <label className="flex min-h-11 items-center gap-2 font-semibold sm:col-span-2">
            <input type="checkbox" name="giftsEnabled" defaultChecked={site.giftsEnabled} className="size-5 accent-pitanga" />
            {t("Mostrar presentes na página", "Show gifts on the page")}
          </label>
          <Field label={t("Sua chave Pix", "Your Pix key")} htmlFor="pk" hint={t("CPF, CNPJ, celular, e-mail ou chave aleatória. Os convidados veem a chave para pagar.", "CPF, CNPJ, mobile, email or random key. Guests see the key to pay.")}><Input id="pk" name="pixKey" defaultValue={site.pixKey ?? ""} maxLength={80} autoComplete="off" /></Field>
          <Field label={t("Nome do titular", "Account holder name")} htmlFor="pn" hint={t("Como aparece no banco (até 25 letras).", "As shown by the bank (up to 25 letters).")}><Input id="pn" name="pixName" defaultValue={site.pixName ?? ""} maxLength={25} /></Field>
          <Field label={t("Cidade do titular", "Account holder city")} htmlFor="pc"><Input id="pc" name="pixCity" defaultValue={site.pixCity ?? ""} maxLength={15} placeholder="Rio de Janeiro" /></Field>
          <div className="sm:col-span-2"><Field label={t("Recado sobre os presentes (opcional)", "Note about gifts (optional)")} htmlFor="gi"><Textarea id="gi" name="giftsIntro" rows={3} maxLength={400} defaultValue={site.giftsIntro ?? ""} placeholder={t("Sua presença é o melhor presente! Se quiser nos presentear…", "Your presence is the best gift! If you'd like to give us something…")} /></Field></div>
          <div className="sm:col-span-2"><Button type="submit">{t("Salvar presentes", "Save gifts")}</Button></div>
        </StatefulForm>
      </Panel>

      <Panel>
        <h2 className="text-xl font-bold">{t("Lista de presentes", "Gift list")}</h2>
        <p className="text-sm text-ink-soft">{t("Ideias com valor sugerido (ex.: Jantar da lua de mel, R$ 200). Sempre existe também a opção de valor livre.", "Ideas with a suggested amount (e.g. Honeymoon dinner, R$ 200). There is always an any-amount option too.")}</p>
        {gifts.length > 0 && (
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
            {gifts.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span>
                  <span className="font-semibold">{g.name}</span> · {g.amount ? formatBRL(g.amount) : t("valor livre", "any amount")}
                  {g.description && <span className="block text-sm text-ink-soft">{g.description}</span>}
                  {byGift.get(g.id) ? <span className="block text-xs text-folha">{t(`${formatBRL(byGift.get(g.id)!)} recebidos neste presente`, `${formatBRL(byGift.get(g.id)!)} received for this gift`)}</span> : null}
                </span>
                <form action={removeGiftAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="giftId" value={g.id} /><button className="min-h-10 text-sm font-semibold text-pitanga-dark underline" aria-label={t(`Remover ${g.name}`, `Remove ${g.name}`)}>{t("Remover", "Remove")}</button></form>
              </li>
            ))}
          </ul>
        )}
        <StatefulForm action={addGiftAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_160px_auto] sm:items-end">
          <input type="hidden" name="siteId" value={site.id} />
          <Field label={t("Presente", "Gift")} htmlFor="gn"><Input id="gn" name="name" required maxLength={80} placeholder={t("Ex.: Bolo da festa", "E.g. Party cake")} /></Field>
          <Field label={t("Descrição (opcional)", "Description (optional)")} htmlFor="gd"><Input id="gd" name="description" maxLength={240} /></Field>
          <Field label={t("Valor (R$)", "Amount (R$)")} htmlFor="ga" hint={t("Vazio = livre", "Empty = any")}><Input id="ga" name="amount" inputMode="decimal" /></Field>
          <Button type="submit" variant="dark">{t("Adicionar", "Add")}</Button>
        </StatefulForm>
      </Panel>

      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-xl font-bold">{t("Presentes recebidos", "Gifts received")}</h2>
          <p className="text-sm"><span className="font-semibold">{formatBRL(stats.confirmed)}</span> {t("confirmados", "confirmed")} · <span className="font-semibold">{formatBRL(stats.declared)}</span> {t("a conferir", "to check")}</p>
        </div>
        <p className="text-sm text-ink-soft">{t("Confira no extrato do seu banco e confirme. O que você desconsiderar sai do total.", "Check your bank statement and confirm. Whatever you dismiss leaves the total.")}</p>
        {contributions.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-3 text-sm text-ink-soft">{t("Nenhum presente informado ainda.", "No gifts reported yet.")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
            {contributions.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-semibold">{c.guestName} · {formatBRL(c.amount)}</p>
                  <p className="text-xs text-ink-soft">{c.gift?.name ?? t("Valor livre", "Any amount")} · {formatDateTime(c.createdAt, lang)}</p>
                  {c.message && <p className="mt-1 whitespace-pre-line text-sm">“{c.message}”</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ContributionBadge status={c.status} t={t} />
                  {c.status !== "CONFIRMED" && (
                    <form action={contributionAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="contributionId" value={c.id} /><input type="hidden" name="status" value="CONFIRMED" /><Button size="sm" variant="success">{t("Recebi", "Received")}</Button></form>
                  )}
                  {c.status === "DECLARED" && (
                    <form action={contributionAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="contributionId" value={c.id} /><input type="hidden" name="status" value="CANCELLED" /><Button size="sm" variant="ghost">{t("Não recebi", "Not received")}</Button></form>
                  )}
                  {c.status !== "DECLARED" && (
                    <form action={contributionAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="contributionId" value={c.id} /><input type="hidden" name="status" value="DECLARED" /><button className="min-h-9 text-xs font-semibold underline">{t("Desfazer", "Undo")}</button></form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
