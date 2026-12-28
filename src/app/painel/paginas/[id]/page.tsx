import "@/components/event-site/fonts";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import QRCode from "qrcode";
import { Download, Eye, FileText, Gift, Hourglass, MessageSquareHeart, Users } from "lucide-react";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { InviteShare, SitePhotoUploader } from "@/components/event-site/host-tools";
import { TemplatePicker } from "@/components/event-site/template-picker";
import { BackLink, ScrollTabs } from "@/components/mobile-ui";
import { StatefulForm } from "@/components/stateful-form";
import { Flash } from "@/components/status";
import { Alert, Badge, Button, EmptyState, Field, Input, LinkButton, Panel, Select, Textarea } from "@/components/ui";
import { formatBRL, formatDate, formatDateTime } from "@/lib/format";
import type { Lang, T } from "@/lib/i18n";
import { templateOf } from "@/lib/site-templates";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { contributionReceipts, eventGifts, eventGuests, eventSiteMedia, eventSites, giftContributions } from "@/server/db/schema";
import { appBaseUrl } from "@/server/email";
import { getT } from "@/server/i18n";
import { SITE_LIMITS, siteStats } from "@/server/services/event-sites";
import {
  addGiftAction, addGuestsAction, contributionAction, coverPhotoAction, decideGuestAction, deleteSiteAction, giftSettingsAction, maxCompanionsAction,
  publishAction, removeGiftAction, removeGuestAction, removeSitePhotoAction, resetGuestLinkAction, resetInviteLinkAction, updateGuestAction, updateSiteAction,
} from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Página do evento", "Event page") };
}

type Tab = "painel" | "pagina" | "convidados" | "presentes";
type Site = typeof eventSites.$inferSelect;
type Stats = Awaited<ReturnType<typeof siteStats>>;

export default async function SiteEditor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string; ok?: string; erro?: string; filtro?: string }> }) {
  const user = await requireUser(["CONSUMER"], "/painel/paginas");
  const { id } = await params;
  const sp = await searchParams;
  const { lang, t } = await getT();
  const site = await db.query.eventSites.findFirst({ where: and(eq(eventSites.id, id), eq(eventSites.ownerId, user.id)) });
  if (!site) notFound();
  const tab: Tab = (["painel", "pagina", "convidados", "presentes"] as const).find((x) => x === sp.aba) ?? "painel";
  const stats = await siteStats(site.id);
  const link = `${await appBaseUrl()}/convite/${site.inviteToken}`;

  return (
    <div className="mx-auto max-w-5xl px-4 pt-5 md:pt-8">
      <div className="hidden md:block"><BackLink href="/painel/paginas">{t("Páginas de evento", "Event pages")}</BackLink></div>
      <div className="flex flex-wrap items-start justify-between gap-3 md:mt-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[1.6rem] font-bold md:text-3xl">{site.title}</h1>
            <Badge tone={site.status === "PUBLISHED" ? "green" : "neutral"}>{site.status === "PUBLISHED" ? t("Publicada", "Published") : t("Rascunho", "Draft")}</Badge>
          </div>
          <p className="text-sm text-ink-soft">{t(templateOf(site.template).pt, templateOf(site.template).en)} · {formatDate(site.date, lang)}{site.venueName ? ` · ${site.venueName}` : ""}</p>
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
          { href: `/painel/paginas/${site.id}?aba=convidados`, label: t("Convidados", "Guests"), count: stats.awaiting || undefined, active: tab === "convidados" },
          { href: `/painel/paginas/${site.id}?aba=presentes`, label: t("Presentes", "Gifts"), count: stats.count || undefined, active: tab === "presentes" },
        ]}
      />
      <div className="mt-5">
        {tab === "painel" && <Overview site={site} stats={stats} link={link} lang={lang} t={t} />}
        {tab === "pagina" && <PageTab site={site} t={t} />}
        {tab === "convidados" && <GuestsTab site={site} stats={stats} link={link} filter={sp.filtro} lang={lang} t={t} />}
        {tab === "presentes" && <GiftsTab site={site} stats={stats} lang={lang} t={t} />}
      </div>
    </div>
  );
}

const inviteMessage = (site: Site, lang: Lang, t: T) =>
  `${t(`Você está convidado(a) para ${site.title}`, `You're invited to ${site.title}`)}${site.date ? ` (${formatDate(site.date, lang)})` : ""}! ${t("Veja os detalhes e confirme sua presença:", "See the details and RSVP:")}`;

async function LinkCard({ site, link, lang, t }: { site: Site; link: string; lang: Lang; t: T }) {
  const qr = await QRCode.toDataURL(link, { margin: 1, width: 480 });
  return (
    <Panel>
      <div className="grid gap-5 sm:grid-cols-[1fr_auto] sm:items-start">
        <div className="min-w-0">
          <h2 className="text-xl font-bold">{t("Link do convite", "Invitation link")}</h2>
          <p className="text-sm text-ink-soft">
            {t(
              "Envie este link para quem você quiser (WhatsApp, grupo da família, e-mail). Cada pessoa informa o nome, se vai e com quem; você aprova cada presença aqui.",
              "Send this link to anyone you like (WhatsApp, family group, email). Each person enters their name, whether they're coming and with whom; you approve each RSVP here.",
            )}
          </p>
          <p className="mt-3 break-all rounded-xl bg-surface px-3 py-2 font-mono text-sm">{link}</p>
          <div className="mt-3"><InviteShare link={link} text={inviteMessage(site, lang, t)} /></div>
          {site.status === "DRAFT" && <p className="mt-3 text-sm font-semibold text-[#8a5a00]">{t("Publique a página para o link começar a abrir.", "Publish the page for the link to start working.")}</p>}
        </div>
        <div className="flex flex-col items-center gap-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt={t("QR Code do link do convite", "Invitation link QR code")} className="size-32 rounded-xl border border-line bg-white p-1" />
          <a href={qr} download={`convite-${site.title.slice(0, 30).replace(/\W+/g, "-").toLowerCase()}.png`} className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold underline"><Download className="size-3.5" aria-hidden />{t("Baixar QR para imprimir", "Download QR to print")}</a>
        </div>
      </div>
    </Panel>
  );
}

async function Overview({ site, stats, link, lang, t }: { site: Site; stats: Stats; link: string; lang: Lang; t: T }) {
  const [messages, gifts] = await Promise.all([
    db.query.eventGuests.findMany({ where: eq(eventGuests.siteId, site.id), orderBy: desc(eventGuests.respondedAt), columns: { name: true, message: true, respondedAt: true }, limit: 60 }),
    db.query.giftContributions.findMany({ where: eq(giftContributions.siteId, site.id), with: { gift: { columns: { name: true } } }, orderBy: desc(giftContributions.createdAt), limit: 5 }),
  ]);
  const withMsg = messages.filter((m) => m.message).slice(0, 6);
  const cards = [
    { icon: Users, label: t("Pessoas confirmadas", "People confirmed"), value: String(stats.people), hint: t(`${stats.yes} respostas aprovadas · ${stats.no} não vão`, `${stats.yes} approved replies · ${stats.no} not coming`), href: "convidados&filtro=sim" },
    { icon: Hourglass, label: t("Aguardando sua aprovação", "Waiting for your approval"), value: String(stats.awaiting), hint: stats.awaiting ? t("Aprove em Convidados", "Approve under Guests") : t("Nada pendente", "Nothing pending"), href: "convidados&filtro=aprovar" },
    { icon: Gift, label: t("Presentes recebidos", "Gifts received"), value: formatBRL(stats.received), hint: t(`${stats.count} com comprovante`, `${stats.count} with receipt`), href: "presentes" },
    { icon: MessageSquareHeart, label: t("Mensagens", "Messages"), value: String(stats.messages), href: "convidados&filtro=mensagem" },
  ];
  return (
    <div className="space-y-6">
      {site.status === "DRAFT" && (
        <Alert tone="info">{t("A página está em rascunho: o link ainda não abre. Coloque as fotos, escolha o modelo, complete a página e clique em Publicar página.", "The page is a draft: the link doesn't open yet. Add photos, pick a template, fill in the page and click Publish page.")}</Alert>
      )}
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <li key={c.label}>
            <Link href={`/painel/paginas/${site.id}?aba=${c.href}`} className="block h-full rounded-2xl border border-line p-4 hover:border-ink">
              <c.icon className="size-5 text-pitanga" aria-hidden />
              <p className="mt-2 font-display text-2xl font-bold">{c.value}</p>
              <p className="text-sm font-semibold">{c.label}</p>
              {c.hint && <p className="mt-0.5 text-xs text-ink-soft">{c.hint}</p>}
            </Link>
          </li>
        ))}
      </ul>
      <PhotosPanel siteId={site.id} photos={await sitePhotos(site.id)} t={t} compact />
      <LinkCard site={site} link={link} lang={lang} t={t} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <h2 className="font-bold">{t("Mensagens dos convidados", "Messages from guests")}</h2>
          {withMsg.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">{t("As mensagens enviadas junto com a resposta aparecem aqui.", "Messages sent with the RSVP show up here.")}</p>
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
        </Panel>
        <Panel>
          <h2 className="font-bold">{t("Últimos presentes", "Latest gifts")}</h2>
          {gifts.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">{t("Cada presente chega com o comprovante do Pix anexado pelo convidado.", "Each gift arrives with the Pix receipt attached by the guest.")}</p>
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
          <Link href={`/painel/paginas/${site.id}?aba=presentes`} className="mt-3 inline-block text-sm font-semibold underline">{t("Ver presentes e comprovantes", "See gifts and receipts")}</Link>
        </Panel>
      </div>
    </div>
  );
}

function ContributionBadge({ status, t }: { status: "DECLARED" | "CONFIRMED" | "CANCELLED"; t: T }) {
  return status === "CONFIRMED" ? <Badge tone="green">{t("Conferido", "Checked")}</Badge> : status === "CANCELLED" ? <Badge tone="neutral">{t("Não recebido", "Not received")}</Badge> : <Badge tone="ink">{t("Com comprovante", "With receipt")}</Badge>;
}

async function PageTab({ site, t }: { site: Site; t: T }) {
  const photos = await sitePhotos(site.id);
  return (
    <div className="space-y-6">
      <PhotosPanel siteId={site.id} photos={photos} t={t} />

      <Panel>
        <h2 className="text-xl font-bold">{t("Modelo e informações", "Template and details")}</h2>
        <StatefulForm action={updateSiteAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="siteId" value={site.id} />
          <TemplatePicker template={site.template} theme={site.theme} sample={site.hosts || site.title} />
          <div className="border-t border-line pt-4 sm:col-span-2"><h3 className="font-bold">{t("Informações da festa", "Party details")}</h3></div>
          <Field label={t("Nome da página", "Page name")} htmlFor="ti"><Input id="ti" name="title" defaultValue={site.title} required maxLength={80} /></Field>
          <Field label={t("Anfitriões / homenageados", "Hosts / guests of honor")} htmlFor="ho" hint={t("Ex.: Ana & Pedro · Lara faz 6 anos. No casamento e nos 15 anos aparece em letra cursiva.", "E.g. Ana & Pedro · Lara turns 6. Shown in script for weddings and quinceañeras.")}><Input id="ho" name="hosts" defaultValue={site.hosts ?? ""} maxLength={80} /></Field>
          <Field label={t("Data", "Date")} htmlFor="da"><Input id="da" name="date" type="date" defaultValue={site.date ?? ""} /></Field>
          <Field label={t("Horário", "Time")} htmlFor="hr"><Input id="hr" name="time" type="time" defaultValue={site.time ?? ""} /></Field>
          <Field label={t("Nome do local", "Venue name")} htmlFor="vn"><Input id="vn" name="venueName" defaultValue={site.venueName ?? ""} maxLength={80} /></Field>
          <Field label={t("Endereço do local", "Venue address")} htmlFor="va" hint={t("Aparece com Ver no mapa e Como chegar.", "Shown with See on the map and Directions.")}><Input id="va" name="venueAddress" defaultValue={site.venueAddress ?? ""} maxLength={160} /></Field>
          <Field label={t("Traje (opcional)", "Dress code (optional)")} htmlFor="dc"><Input id="dc" name="dressCode" defaultValue={site.dressCode ?? ""} maxLength={80} /></Field>
          <Field label={t("Confirmar presença até (opcional)", "RSVP by (optional)")} htmlFor="rd"><Input id="rd" name="rsvpDeadline" type="date" defaultValue={site.rsvpDeadline ?? ""} /></Field>
          <div className="sm:col-span-2">
            <Field label={t("História ou recado de boas-vindas", "Story or welcome note")} htmlFor="hi"><Textarea id="hi" name="story" rows={6} maxLength={3000} defaultValue={site.story ?? ""} /></Field>
          </div>
          <div className="sm:col-span-2">
            <Field label={t("Programação (opcional)", "Schedule (optional)")} htmlFor="pg" hint={t("Uma linha por item, com o horário na frente. Ex.: 16:00 Cerimônia", "One line per item, time first. E.g. 16:00 Ceremony")}>
              <Textarea id="pg" name="schedule" rows={4} maxLength={1500} defaultValue={site.schedule ?? ""} placeholder={"16:00 Cerimônia\n17:30 Recepção\n20:00 Bolo e parabéns"} />
            </Field>
          </div>
          <div className="sm:col-span-2"><Button type="submit">{t("Salvar página", "Save page")}</Button></div>
        </StatefulForm>
      </Panel>

      <Panel>
        <h2 className="font-bold">{t("Apagar página", "Delete page")}</h2>
        <p className="text-sm text-ink-soft">{t("Apaga a página, as respostas, os presentes, os comprovantes e as fotos. Não dá para desfazer.", "Deletes the page, replies, gifts, receipts and photos. This cannot be undone.")}</p>
        <form action={deleteSiteAction} className="mt-3 flex flex-col items-start gap-2">
          <input type="hidden" name="siteId" value={site.id} />
          <ConfirmSubmit name="confirm" label={t("Entendo que isso apaga tudo desta página", "I understand this deletes everything on this page")} button={t("Apagar página", "Delete page")} />
        </form>
      </Panel>
    </div>
  );
}

const sitePhotos = (siteId: string) =>
  db.select({ id: eventSiteMedia.id }).from(eventSiteMedia).where(eq(eventSiteMedia.siteId, siteId)).orderBy(asc(eventSiteMedia.sortOrder));

/**
 * Fotos sempre à vista: no topo da aba Página e no Painel. A primeira é a capa da abertura.
 * `compact` mostra só as miniaturas e o botão (Painel).
 */
function PhotosPanel({ siteId, photos, t, compact = false }: { siteId: string; photos: { id: string }[]; t: T; compact?: boolean }) {
  const full = photos.length >= SITE_LIMITS.photos;
  return (
    <Panel>
      <div id="fotos" className="scroll-mt-24">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold">{t("Fotos da página", "Page photos")}</h2>
          <span className="text-sm text-ink-soft">{photos.length}/{SITE_LIMITS.photos}</span>
        </div>
        <p className="text-sm text-ink-soft">
          {photos.length === 0
            ? t("Comece pela foto de capa: ela abre o convite. Depois, as outras formam a galeria.", "Start with the cover photo: it opens the invitation. The others form the gallery.")
            : t("A primeira é a capa da abertura; as outras formam a galeria. Só quem tem o link do convite vê.", "The first is the opening cover; the rest form the gallery. Only invitation holders see them.")}
        </p>
        <div className="mt-4">
          <SitePhotoUploader siteId={siteId} remaining={SITE_LIMITS.photos - photos.length} />
        </div>
        {full && <p className="mt-2 text-sm font-semibold text-[#8a5a00]">{t(`Limite de ${SITE_LIMITS.photos} fotos. Remova uma para colocar outra.`, `Limit of ${SITE_LIMITS.photos} photos. Remove one to add another.`)}</p>}
        {photos.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-3">
            {photos.map((p, i) => (
              <li key={p.id} className={compact ? "w-20" : "w-28"}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/paginas/midia/${p.id}`} alt={t(`Foto ${i + 1}`, `Photo ${i + 1}`)} className={`${compact ? "size-20" : "size-28"} rounded-xl border border-line object-cover`} />
                {i === 0 && <span className="mt-1 block text-xs font-semibold">{t("Capa", "Cover")}</span>}
                {!compact && (
                  <div className="mt-1 flex flex-wrap gap-x-2 text-xs">
                    {i > 0 && (
                      <form action={coverPhotoAction}><input type="hidden" name="siteId" value={siteId} /><input type="hidden" name="mediaId" value={p.id} /><button className="min-h-8 font-semibold underline">{t("Usar como capa", "Make cover")}</button></form>
                    )}
                    <form action={removeSitePhotoAction}><input type="hidden" name="siteId" value={siteId} /><input type="hidden" name="mediaId" value={p.id} /><button className="min-h-8 font-semibold text-pitanga-dark underline" aria-label={t(`Remover foto ${i + 1}`, `Remove photo ${i + 1}`)}>{t("Remover", "Remove")}</button></form>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {compact && photos.length > 0 && (
          <Link href={`/painel/paginas/${siteId}?aba=pagina#fotos`} className="mt-3 inline-block text-sm font-semibold underline">{t("Trocar a capa ou remover fotos", "Change the cover or remove photos")}</Link>
        )}
      </div>
    </Panel>
  );
}

type GuestRow = typeof eventGuests.$inferSelect;

async function GuestsTab({ site, stats, link, filter, lang, t }: { site: Site; stats: Stats; link: string; filter?: string; lang: Lang; t: T }) {
  const guests = await db.query.eventGuests.findMany({ where: eq(eventGuests.siteId, site.id), orderBy: [desc(eventGuests.respondedAt), asc(eventGuests.name)] });
  const base = await appBaseUrl();
  const filters: { key: string; pt: string; en: string; match: (g: GuestRow) => boolean }[] = [
    { key: "aprovar", pt: "Para aprovar", en: "To approve", match: (g) => g.rsvp === "YES" && g.approval === "PENDING" },
    { key: "sim", pt: "Confirmados", en: "Confirmed", match: (g) => g.rsvp === "YES" && g.approval === "APPROVED" },
    { key: "nao", pt: "Não vão", en: "Not coming", match: (g) => g.rsvp === "NO" },
    { key: "recusados", pt: "Não aprovados", en: "Not approved", match: (g) => g.approval === "DECLINED" && g.rsvp === "YES" },
    { key: "mensagem", pt: "Com mensagem", en: "With message", match: (g) => Boolean(g.message) },
    { key: "todos", pt: "Todos", en: "All", match: () => true },
  ];
  const f = filters.find((x) => x.key === filter) ?? (stats.awaiting ? filters[0] : filters.find((x) => x.key === "todos")!);
  const list = guests.filter(f.match);
  const personal = (name: string) => `${t(`Olá, ${name.split(" ")[0]}! Você está convidado(a) para ${site.title}`, `Hi ${name.split(" ")[0]}! You're invited to ${site.title}`)}${site.date ? ` (${formatDate(site.date, lang)})` : ""}. ${t("Veja os detalhes e confirme presença:", "See the details and RSVP:")}`;

  return (
    <div className="space-y-6">
      <LinkCard site={site} link={link} lang={lang} t={t} />
      <Panel>
        <form action={maxCompanionsAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="siteId" value={site.id} />
          <Field label={t("Cada pessoa pode levar até", "Each person can bring up to")} htmlFor="mc" hint={t("Vale para quem responde pelo link. Você ainda aprova cada um.", "Applies to link replies. You still approve each one.")}>
            <Select id="mc" name="maxCompanions" defaultValue={String(site.maxCompanions)}>
              {Array.from({ length: SITE_LIMITS.maxCompanions + 1 }, (_, i) => <option key={i} value={i}>{i === 0 ? t("Nenhum acompanhante", "No plus-ones") : t(`${i} ${i === 1 ? "acompanhante" : "acompanhantes"}`, `${i} plus-one${i === 1 ? "" : "s"}`)}</option>)}
            </Select>
          </Field>
          <Button size="sm" variant="dark">{t("Salvar", "Save")}</Button>
        </form>
      </Panel>

      <section aria-labelledby="respostas">
        <h2 id="respostas" className="text-xl font-bold">{t(`Respostas (${guests.length}) · ${stats.people} pessoas confirmadas`, `Replies (${guests.length}) · ${stats.people} people confirmed`)}</h2>
        <div className="no-scrollbar -mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0" role="group" aria-label={t("Filtrar respostas", "Filter replies")}>
          {filters.map((x) => (
            <Link key={x.key} href={`/painel/paginas/${site.id}?aba=convidados&filtro=${x.key}`} aria-current={x.key === f.key ? "true" : undefined} className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-3 text-sm font-semibold ${x.key === f.key ? "bg-ink text-white" : "bg-surface text-ink-soft hover:text-ink"}`}>
              {t(x.pt, x.en)} ({guests.filter(x.match).length})
            </Link>
          ))}
        </div>
        {list.length === 0 ? (
          <div className="mt-3"><EmptyState title={guests.length ? t("Nada por aqui", "Nothing here") : t("Ninguém respondeu ainda", "No replies yet")} body={guests.length ? t("Escolha outro filtro.", "Pick another filter.") : t("Envie o link do convite. As respostas aparecem aqui para você aprovar.", "Send the invitation link. Replies show up here for you to approve.")} /></div>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
            {list.map((g) => (
              <li key={g.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">{g.name}{g.groupName && <span className="ml-2 text-xs font-normal text-ink-soft">{g.groupName}</span>}</p>
                    <p className="text-sm text-ink-soft">
                      {g.rsvp === "YES" ? t(`Vai${g.companions ? ` + ${g.companions}` : ""}`, `Coming${g.companions ? ` + ${g.companions}` : ""}`) : g.rsvp === "NO" ? t("Não vai", "Not coming") : g.openedAt ? t("Abriu o convite, sem resposta", "Opened, no answer") : t("Ainda não abriu", "Not opened yet")}
                      {g.companionNames && ` · ${g.companionNames}`}
                      {g.respondedAt && ` · ${formatDateTime(g.respondedAt, lang)}`}
                      {!g.viaLink && ` · ${t("convite individual", "individual invitation")}`}
                    </p>
                    {g.message && <p className="mt-1 whitespace-pre-line rounded-xl bg-surface p-2 text-sm">“{g.message}”</p>}
                  </div>
                  <Badge tone={g.rsvp === "NO" ? "neutral" : g.approval === "PENDING" && g.rsvp === "YES" ? "yellow" : g.approval === "DECLINED" ? "red" : g.rsvp === "YES" ? "green" : "neutral"}>
                    {g.rsvp === "NO" ? t("Não vai", "Not coming") : g.rsvp === "PENDING" ? t("Sem resposta", "No answer") : g.approval === "PENDING" ? t("Para aprovar", "To approve") : g.approval === "DECLINED" ? t("Não aprovado", "Not approved") : t("Confirmado", "Confirmed")}
                  </Badge>
                </div>
                {g.rsvp === "YES" && g.approval === "PENDING" && (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <form action={decideGuestAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="guestId" value={g.id} /><input type="hidden" name="decision" value="APPROVED" /><input type="hidden" name="filtro" value={f.key} />
                      {g.companions > 0 && (
                        <label className="text-sm font-semibold">
                          <span className="sr-only">{t("Acompanhantes aprovados", "Approved plus-ones")}</span>
                          <select name="companions" defaultValue={g.companions} className="h-11 rounded-xl border border-line bg-white px-3 text-base md:h-9 md:text-sm">
                            {Array.from({ length: g.companions + 1 }, (_, i) => <option key={i} value={i}>{i === 0 ? t("Só a pessoa", "Just them") : t(`+ ${i} ${i === 1 ? "acompanhante" : "acompanhantes"}`, `+ ${i} plus-one${i === 1 ? "" : "s"}`)}</option>)}
                          </select>
                        </label>
                      )}
                      <Button size="sm" variant="success">{t("Aprovar presença", "Approve")}</Button>
                    </form>
                    <form action={decideGuestAction}>
                      <input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="guestId" value={g.id} /><input type="hidden" name="decision" value="DECLINED" /><input type="hidden" name="filtro" value={f.key} />
                      <Button size="sm" variant="ghost">{t("Não aprovar", "Decline")}</Button>
                    </form>
                  </div>
                )}
                {g.approval === "DECLINED" && g.rsvp === "YES" && (
                  <form action={decideGuestAction} className="mt-2">
                    <input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="guestId" value={g.id} /><input type="hidden" name="decision" value="PENDING" /><input type="hidden" name="filtro" value={f.key} />
                    <button className="min-h-10 text-sm font-semibold underline">{t("Rever decisão", "Reconsider")}</button>
                  </form>
                )}
                <details className="mt-2 text-sm">
                  <summary className="inline-flex min-h-10 cursor-pointer items-center font-semibold text-ink-soft">{t("Mais opções", "More options")}</summary>
                  <div className="mt-2 space-y-3">
                    <div>
                      <p className="mb-1 text-xs text-ink-soft">{t("Link pessoal desta pessoa (para ela mudar a resposta):", "This person's personal link (to change their reply):")}</p>
                      <InviteShare link={`${base}/convite/${g.token}`} text={personal(g.name)} compact />
                    </div>
                    {!g.viaLink && (
                      <form action={updateGuestAction} className="grid gap-2 sm:grid-cols-[1fr_140px_160px_auto] sm:items-end">
                        <input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="guestId" value={g.id} />
                        <Field label={t("Nome", "Name")} htmlFor={`n-${g.id}`}><Input id={`n-${g.id}`} name="name" defaultValue={g.name} required maxLength={80} /></Field>
                        <Field label={t("Acompanhantes", "Plus-ones")} htmlFor={`c-${g.id}`}><Input id={`c-${g.id}`} name="maxCompanions" type="number" min={0} max={SITE_LIMITS.maxCompanions} defaultValue={g.maxCompanions} /></Field>
                        <Field label={t("Grupo", "Group")} htmlFor={`g-${g.id}`}><Input id={`g-${g.id}`} name="groupName" defaultValue={g.groupName ?? ""} maxLength={40} /></Field>
                        <Button size="sm" variant="dark">{t("Salvar", "Save")}</Button>
                      </form>
                    )}
                    <div className="flex flex-wrap gap-3">
                      <form action={resetGuestLinkAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="guestId" value={g.id} /><button className="min-h-10 font-semibold underline">{t("Trocar link pessoal", "Replace personal link")}</button></form>
                      <form action={removeGuestAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="guestId" value={g.id} /><button className="min-h-10 font-semibold text-pitanga-dark underline">{t("Remover", "Remove")}</button></form>
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Panel>
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-bold">{t("Prefere convites individuais? (opcional)", "Prefer individual invitations? (optional)")}</summary>
          <p className="mt-1 text-sm text-ink-soft">{t("Se quiser, cadastre pessoas específicas: cada uma recebe um link pessoal e já entra aprovada. Uma linha por convite: Nome; acompanhantes; grupo.", "If you want, add specific people: each gets a personal link and is pre-approved. One line per invitation: Name; plus-ones; group.")}</p>
          <StatefulForm action={addGuestsAction} className="mt-3 space-y-3">
            <input type="hidden" name="siteId" value={site.id} />
            <label htmlFor="gl" className="sr-only">{t("Lista de convidados", "Guest list")}</label>
            <Textarea id="gl" name="guests" rows={4} required placeholder={t("Vó Lúcia; 1; Família\nPadrinhos; 2", "Grandma Lucy; 1; Family\nGodparents; 2")} />
            <Button type="submit" variant="dark">{t("Criar convites individuais", "Create individual invitations")}</Button>
          </StatefulForm>
        </details>
        <form action={resetInviteLinkAction} className="mt-4 border-t border-line pt-4">
          <input type="hidden" name="siteId" value={site.id} />
          <p className="text-sm text-ink-soft">{t("O link foi parar onde não devia? Troque: o antigo para de funcionar e as respostas recebidas continuam.", "Did the link end up where it shouldn't? Replace it: the old one stops working and replies already received stay.")}</p>
          <button className="mt-1 min-h-10 text-sm font-semibold underline">{t("Trocar link do convite", "Replace invitation link")}</button>
        </form>
      </Panel>
    </div>
  );
}

async function GiftsTab({ site, stats, lang, t }: { site: Site; stats: Stats; lang: Lang; t: T }) {
  const [gifts, contributions, receipts] = await Promise.all([
    db.query.eventGifts.findMany({ where: eq(eventGifts.siteId, site.id), orderBy: asc(eventGifts.sortOrder) }),
    db.query.giftContributions.findMany({ where: eq(giftContributions.siteId, site.id), with: { gift: { columns: { name: true } } }, orderBy: desc(giftContributions.createdAt) }),
    db
      .select({ contributionId: contributionReceipts.contributionId, contentType: contributionReceipts.contentType })
      .from(contributionReceipts)
      .innerJoin(giftContributions, eq(giftContributions.id, contributionReceipts.contributionId))
      .where(eq(giftContributions.siteId, site.id)),
  ]);
  const receiptOf = new Map(receipts.map((r) => [r.contributionId, r.contentType]));
  const byGift = new Map<string, number>();
  for (const c of contributions) if (c.giftId && c.status !== "CANCELLED") byGift.set(c.giftId, (byGift.get(c.giftId) ?? 0) + c.amount);

  return (
    <div className="space-y-6">
      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-xl font-bold">{t("Presentes recebidos", "Gifts received")}</h2>
          <p className="text-sm"><span className="font-display text-2xl font-bold">{formatBRL(stats.received)}</span> {t(`em ${stats.count} ${stats.count === 1 ? "presente" : "presentes"}`, `in ${stats.count} gift${stats.count === 1 ? "" : "s"}`)}</p>
        </div>
        <p className="text-sm text-ink-soft">
          {t(
            "Cada presente chega com o comprovante do Pix anexado pelo convidado, para você identificar quem mandou sem abrir o extrato. Se um valor não entrou na sua conta, marque Não recebi.",
            "Each gift comes with the Pix receipt attached by the guest, so you can tell who sent it without opening your statement. If an amount didn't reach your account, mark Not received.",
          )}
        </p>
        {contributions.length === 0 ? (
          <p className="mt-3 rounded-xl bg-surface p-3 text-sm text-ink-soft">{t("Nenhum presente ainda.", "No gifts yet.")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
            {contributions.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-semibold">{c.guestName} · {formatBRL(c.amount)}</p>
                  <p className="text-xs text-ink-soft">{c.gift?.name ?? t("Valor livre", "Any amount")} · {formatDateTime(c.createdAt, lang)}</p>
                  {c.message && <p className="mt-1 whitespace-pre-line text-sm">“{c.message}”</p>}
                  {receiptOf.has(c.id) && (
                    <a href={`/api/paginas/comprovante/${c.id}`} target="_blank" rel="noopener" className="mt-1 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold underline">
                      <FileText className="size-4" aria-hidden />{t("Ver comprovante", "View receipt")}{receiptOf.get(c.id) === "application/pdf" ? " (PDF)" : ""}
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ContributionBadge status={c.status} t={t} />
                  {c.status === "DECLARED" && (
                    <>
                      <form action={contributionAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="contributionId" value={c.id} /><input type="hidden" name="status" value="CONFIRMED" /><Button size="sm" variant="success">{t("Conferido", "Checked")}</Button></form>
                      <form action={contributionAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="contributionId" value={c.id} /><input type="hidden" name="status" value="CANCELLED" /><Button size="sm" variant="ghost">{t("Não recebi", "Not received")}</Button></form>
                    </>
                  )}
                  {c.status !== "DECLARED" && (
                    <form action={contributionAction}><input type="hidden" name="siteId" value={site.id} /><input type="hidden" name="contributionId" value={c.id} /><input type="hidden" name="status" value="DECLARED" /><button className="min-h-9 text-xs font-semibold underline">{t("Desfazer", "Undo")}</button></form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-ink-soft">{t("Comprovantes podem ser editados por quem envia. Em caso de dúvida sobre um valor alto, confira no seu banco.", "Receipts can be edited by the sender. If in doubt about a large amount, check with your bank.")}</p>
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
        <h2 className="text-xl font-bold">{t("Pix para receber", "Pix to receive")}</h2>
        <p className="text-sm text-ink-soft">{t("O dinheiro vai direto para você: a Planfest não recebe, não repassa e não cobra taxa.", "The money goes straight to you: Planfest neither receives, forwards nor charges a fee.")}</p>
        <StatefulForm action={giftSettingsAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="siteId" value={site.id} />
          <label className="flex min-h-11 items-center gap-2 font-semibold sm:col-span-2">
            <input type="checkbox" name="giftsEnabled" defaultChecked={site.giftsEnabled} className="size-5 accent-pitanga" />
            {t("Mostrar presentes na página", "Show gifts on the page")}
          </label>
          <Field label={t("Sua chave Pix", "Your Pix key")} htmlFor="pk" hint={t("CPF, CNPJ, celular, e-mail ou chave aleatória. Os convidados veem a chave para pagar.", "CPF, CNPJ, mobile, email or random key. Guests see the key to pay.")}><Input id="pk" name="pixKey" defaultValue={site.pixKey ?? ""} maxLength={80} autoComplete="off" /></Field>
          <Field label={t("Nome do titular", "Account holder name")} htmlFor="pn" hint={t("Como aparece no banco (até 25 letras).", "As shown by the bank (up to 25 letters).")}><Input id="pn" name="pixName" defaultValue={site.pixName ?? ""} maxLength={25} /></Field>
          <Field label={t("Cidade do titular", "Account holder city")} htmlFor="pc"><Input id="pc" name="pixCity" defaultValue={site.pixCity ?? ""} maxLength={15} placeholder="Rio de Janeiro" /></Field>
          <div className="sm:col-span-2"><Field label={t("Recado sobre os presentes (opcional)", "Note about gifts (optional)")} htmlFor="gi" hint={t("Em branco, usamos o texto do modelo.", "Leave empty to use the template's text.")}><Textarea id="gi" name="giftsIntro" rows={3} maxLength={400} defaultValue={site.giftsIntro ?? ""} /></Field></div>
          <div className="sm:col-span-2"><Button type="submit">{t("Salvar presentes", "Save gifts")}</Button></div>
        </StatefulForm>
      </Panel>
    </div>
  );
}
