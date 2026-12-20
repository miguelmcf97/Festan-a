import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { BusinessRuleError } from "@/lib/quote-rules";
import { normalizePixKey } from "@/lib/pix";
import { MAX_VIDEOS, parseVideoUrl, type VideoRef } from "@/lib/video";
import { paletteOf, TEMPLATE_KEYS, templateForEventType, templateOf, type TemplateKey } from "@/lib/site-templates";
import { reaisToCents } from "@/lib/format";
import { db } from "../db";
import { contributionReceipts, eventGifts, eventGuests, eventSiteMedia, eventSites, events, giftContributions } from "../db/schema";
import { notify } from "./quotes";

/**
 * Página do evento do anfitrião (cliente). Regras em docs/REGRAS_DE_NEGOCIO.md §"Página do evento".
 * - Só o dono edita. A página publicada abre pelo LINK DA FESTA (/convite/{inviteToken}), que o anfitrião
 *   compartilha onde quiser: quem abre informa nome, acompanhantes e mensagem, e o anfitrião APROVA a presença.
 *   Convites cadastrados um a um pelo anfitrião (link pessoal /convite/{token do convidado}) já entram aprovados.
 * - Presentes em dinheiro: Pix direto para a chave do anfitrião. A Planfest não recebe, não repassa e não cobra
 *   taxa sobre esses valores (taxa sobre contribuições só com pagamento integrado — Fase 4). Os valores são
 *   enviados com o COMPROVANTE do Pix anexado pelo convidado; o anfitrião pode marcar "Não recebi".
 */

export const SITE_LIMITS = { guests: 500, gifts: 60, photos: 12, maxCompanions: 10, receiptBytes: 5_000_000 } as const;

const newToken = () => randomBytes(16).toString("base64url"); // 22 caracteres, imprevisível
const newInviteToken = () => randomBytes(16).toString("hex"); // link da festa: 32 caracteres
export const TOKEN_RE = /^[A-Za-z0-9_-]{16,40}$/;
/** Cookie que lembra quem já respondeu pelo link da festa (guarda o token pessoal do convidado). */
export const guestCookieName = (siteId: string) => `pf_g_${siteId.replace(/[^A-Za-z0-9]/g, "").slice(0, 36)}`;

// ───────────── Acesso ─────────────

export async function mySite(ownerId: string, siteId: string) {
  const s = await db.query.eventSites.findFirst({ where: and(eq(eventSites.id, siteId), eq(eventSites.ownerId, ownerId)) });
  if (!s) throw new BusinessRuleError("Página não encontrada.");
  return s;
}

export async function mySites(ownerId: string) {
  const sites = await db.query.eventSites.findMany({ where: eq(eventSites.ownerId, ownerId), orderBy: desc(eventSites.updatedAt) });
  const stats = await Promise.all(sites.map((s) => siteStats(s.id)));
  return sites.map((s, i) => ({ ...s, stats: stats[i] }));
}

// ───────────── Página ─────────────

export async function createSite(ownerId: string, input: { title: string; eventId?: string | null; template?: string | null }) {
  const title = input.title.trim().slice(0, 80);
  if (title.length < 3) throw new BusinessRuleError("Dê um nome para a página (ex.: Aniversário de 6 anos da Lara).");
  const [{ n }] = await db.select({ n: count() }).from(eventSites).where(eq(eventSites.ownerId, ownerId));
  if (n >= 20) throw new BusinessRuleError("Você já tem 20 páginas de evento. Apague uma para criar outra.");
  // Pode partir de um evento já planejado na Planfest (data e local vêm junto)
  const ev = input.eventId ? await db.query.events.findFirst({ where: and(eq(events.id, input.eventId), eq(events.ownerId, ownerId)), with: { location: true } }) : null;
  const template = (input.template && TEMPLATE_KEYS.includes(input.template as TemplateKey) ? input.template : templateForEventType(ev?.type)) as TemplateKey;
  const tpl = templateOf(template);
  const [s] = await db
    .insert(eventSites)
    .values({
      ownerId,
      eventId: ev?.id ?? null,
      title,
      template,
      theme: paletteOf(tpl, null).key,
      giftsEnabled: tpl.giftsByDefault,
      inviteToken: newInviteToken(),
      date: ev?.date ?? null,
      venueAddress: ev?.location ? `${ev.location.name}, ${ev.location.city}` : (ev?.locationText ?? null),
    })
    .returning();
  return s;
}

const text = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
export const siteSchema = z.object({
  title: z.string().trim().min(3, "Dê um nome para a página").max(80),
  hosts: text(80),
  story: text(3000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida").optional().or(z.literal("")).transform((v) => v || null),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Horário inválido (ex.: 16:00)").optional().or(z.literal("")).transform((v) => v || null),
  venueName: text(80),
  venueAddress: text(160),
  dressCode: text(80),
  template: z.enum(TEMPLATE_KEYS as [TemplateKey, ...TemplateKey[]]).default("classico"),
  theme: z.string().max(20).default(""),
  schedule: text(1500),
  videos: z.array(z.string().max(300)).max(MAX_VIDEOS, `Até ${MAX_VIDEOS} vídeos.`).default([]),
  rsvpDeadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Prazo inválido").optional().or(z.literal("")).transform((v) => v || null),
});

export async function updateSite(ownerId: string, siteId: string, data: z.infer<typeof siteSchema>) {
  await mySite(ownerId, siteId);
  if (data.rsvpDeadline && data.date && data.rsvpDeadline > data.date) throw new BusinessRuleError("O prazo para confirmar presença precisa ser antes da data da festa.");
  const videos: VideoRef[] = [];
  for (const raw of data.videos.map((v) => v.trim()).filter(Boolean)) {
    const v = parseVideoUrl(raw);
    if (!v) throw new BusinessRuleError(`Não reconhecemos o vídeo "${raw.slice(0, 60)}". Use um link do YouTube, Vimeo ou Google Drive.`);
    if (!videos.some((x) => x.provider === v.provider && x.id === v.id)) videos.push(v);
  }
  const theme = paletteOf(templateOf(data.template), data.theme).key;
  await db.update(eventSites).set({ ...data, theme, videos }).where(eq(eventSites.id, siteId));
}

/** Troca o link da festa (se foi parar onde não devia). O antigo para de funcionar; os links pessoais continuam. */
export async function resetInviteLink(ownerId: string, siteId: string) {
  await mySite(ownerId, siteId);
  await db.update(eventSites).set({ inviteToken: newInviteToken() }).where(eq(eventSites.id, siteId));
}

export async function setMaxCompanions(ownerId: string, siteId: string, n: number) {
  await mySite(ownerId, siteId);
  await db.update(eventSites).set({ maxCompanions: Math.max(0, Math.min(SITE_LIMITS.maxCompanions, Math.trunc(n))) }).where(eq(eventSites.id, siteId));
}

export const pixSchema = z.object({
  giftsEnabled: z.boolean(),
  giftsIntro: text(400),
  pixKey: text(80),
  pixName: text(25),
  pixCity: text(15),
});

export async function updateGiftSettings(ownerId: string, siteId: string, d: z.infer<typeof pixSchema>) {
  await mySite(ownerId, siteId);
  let key: string | null = null;
  if (d.pixKey) {
    const k = normalizePixKey(d.pixKey);
    if (!k.ok) throw new BusinessRuleError("Chave Pix inválida. Use CPF, CNPJ, celular com DDD, e-mail ou chave aleatória.");
    key = k.key;
    if (!d.pixName || !d.pixCity) throw new BusinessRuleError("Informe o nome e a cidade do titular da chave Pix (aparecem no banco do convidado).");
  }
  await db.update(eventSites).set({ giftsEnabled: d.giftsEnabled, giftsIntro: d.giftsIntro, pixKey: key, pixName: key ? d.pixName : null, pixCity: key ? d.pixCity : null }).where(eq(eventSites.id, siteId));
}

/** Publicar exige data e local; com presentes em dinheiro ativos, também a chave Pix. */
export async function setPublished(ownerId: string, siteId: string, publish: boolean) {
  const s = await mySite(ownerId, siteId);
  if (publish) {
    const missing: string[] = [];
    if (!s.date) missing.push("data");
    if (!s.venueName && !s.venueAddress) missing.push("local");
    if (s.giftsEnabled) {
      const [{ n }] = await db.select({ n: count() }).from(eventGifts).where(and(eq(eventGifts.siteId, siteId), eq(eventGifts.active, true)));
      if (n > 0 && !s.pixKey) missing.push("chave Pix para os presentes");
    }
    if (missing.length) throw new BusinessRuleError(`Para publicar, falta: ${missing.join(", ")}.`);
  }
  await db.update(eventSites).set({ status: publish ? "PUBLISHED" : "DRAFT" }).where(eq(eventSites.id, siteId));
}

export async function deleteSite(ownerId: string, siteId: string) {
  await mySite(ownerId, siteId);
  await db.delete(eventSites).where(eq(eventSites.id, siteId)); // convidados, presentes, fotos e contribuições em cascata
}

// ───────────── Convidados ─────────────

/** "Ana Souza; 2; Família" → nome, acompanhantes, grupo. Uma linha por convidado (ou família). */
export function parseGuestLines(raw: string): { name: string; maxCompanions: number; groupName: string | null }[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [name, comp, group] = l.split(/[;\t]/).map((x) => x.trim());
      const n = Math.max(0, Math.min(SITE_LIMITS.maxCompanions, Number.parseInt(comp ?? "0", 10) || 0));
      return { name: name.slice(0, 80), maxCompanions: n, groupName: group ? group.slice(0, 40) : null };
    })
    .filter((g) => g.name.length >= 2);
}

export async function addGuests(ownerId: string, siteId: string, list: { name: string; maxCompanions: number; groupName: string | null }[]) {
  await mySite(ownerId, siteId);
  if (!list.length) throw new BusinessRuleError("Escreva pelo menos um nome (um por linha).");
  const [{ n }] = await db.select({ n: count() }).from(eventGuests).where(eq(eventGuests.siteId, siteId));
  if (n + list.length > SITE_LIMITS.guests) throw new BusinessRuleError(`Limite de ${SITE_LIMITS.guests} convites por página.`);
  await db.insert(eventGuests).values(list.map((g) => ({ ...g, siteId, token: newToken(), approval: "APPROVED" as const })));
  return list.length;
}

export async function updateGuest(ownerId: string, siteId: string, guestId: string, d: { name: string; maxCompanions: number; groupName: string | null }) {
  await mySite(ownerId, siteId);
  const g = await db.query.eventGuests.findFirst({ where: and(eq(eventGuests.id, guestId), eq(eventGuests.siteId, siteId)) });
  if (!g) throw new BusinessRuleError("Convidado não encontrado.");
  await db
    .update(eventGuests)
    .set({ name: d.name, groupName: d.groupName, maxCompanions: d.maxCompanions, companions: Math.min(g.companions, d.maxCompanions) })
    .where(eq(eventGuests.id, guestId));
}

export async function removeGuest(ownerId: string, siteId: string, guestId: string) {
  await mySite(ownerId, siteId);
  await db.delete(eventGuests).where(and(eq(eventGuests.id, guestId), eq(eventGuests.siteId, siteId)));
}

/** Troca o link pessoal (se foi encaminhado para quem não devia). O link antigo para de funcionar. */
export async function resetGuestLink(ownerId: string, siteId: string, guestId: string) {
  await mySite(ownerId, siteId);
  await db.update(eventGuests).set({ token: newToken() }).where(and(eq(eventGuests.id, guestId), eq(eventGuests.siteId, siteId)));
}

/** O anfitrião aprova a presença (pode reduzir os acompanhantes pedidos) ou recusa com delicadeza. */
export async function decideGuest(ownerId: string, siteId: string, guestId: string, decision: "APPROVED" | "DECLINED" | "PENDING", companions?: number) {
  await mySite(ownerId, siteId);
  const g = await db.query.eventGuests.findFirst({ where: and(eq(eventGuests.id, guestId), eq(eventGuests.siteId, siteId)) });
  if (!g) throw new BusinessRuleError("Convidado não encontrado.");
  const c = decision === "APPROVED" && companions != null ? Math.max(0, Math.min(g.companions, Math.trunc(companions))) : g.companions;
  await db.update(eventGuests).set({ approval: decision, companions: c }).where(eq(eventGuests.id, guestId));
}

// ───────────── Presentes ─────────────

export const giftSchema = z.object({
  name: z.string().trim().min(2, "Dê um nome ao presente").max(80),
  description: text(240),
  amount: z.string().optional(),
});

export async function addGift(ownerId: string, siteId: string, d: z.infer<typeof giftSchema>) {
  await mySite(ownerId, siteId);
  const [{ n }] = await db.select({ n: count() }).from(eventGifts).where(eq(eventGifts.siteId, siteId));
  if (n >= SITE_LIMITS.gifts) throw new BusinessRuleError(`Limite de ${SITE_LIMITS.gifts} presentes por página.`);
  const amount = reaisToCents(d.amount);
  if (amount != null && (amount < 100 || amount > 5_000_000)) throw new BusinessRuleError("Use um valor entre R$ 1 e R$ 50.000, ou deixe em branco para valor livre.");
  await db.insert(eventGifts).values({ siteId, name: d.name, description: d.description, amount, sortOrder: n });
}

export async function removeGift(ownerId: string, siteId: string, giftId: string) {
  await mySite(ownerId, siteId);
  // contribuições já informadas ficam (sem o vínculo com o presente)
  await db.delete(eventGifts).where(and(eq(eventGifts.id, giftId), eq(eventGifts.siteId, siteId)));
}

/** O anfitrião confere no extrato e confirma (ou desconsidera) o Pix informado pelo convidado. */
export async function setContributionStatus(ownerId: string, siteId: string, contributionId: string, status: "CONFIRMED" | "CANCELLED" | "DECLARED") {
  await mySite(ownerId, siteId);
  await db
    .update(giftContributions)
    .set({ status, confirmedAt: status === "CONFIRMED" ? new Date() : null })
    .where(and(eq(giftContributions.id, contributionId), eq(giftContributions.siteId, siteId)));
}

// ───────────── Lado do convidado (link pessoal) ─────────────

/**
 * O que abre em /convite/{token}: o LINK DA FESTA (token da página) ou o LINK PESSOAL de um convidado.
 * Rascunho, link trocado ou token desconhecido → null.
 * `knownGuestToken`: quem já respondeu pelo link da festa volta reconhecido (cookie do convidado).
 */
export async function inviteView(token: string, knownGuestToken?: string | null) {
  if (!TOKEN_RE.test(token)) return null;
  let site = await db.query.eventSites.findFirst({ where: and(eq(eventSites.inviteToken, token), eq(eventSites.status, "PUBLISHED")) });
  let guest: typeof eventGuests.$inferSelect | null = null;
  let via: "site" | "guest" = "site";
  if (site) {
    if (knownGuestToken && TOKEN_RE.test(knownGuestToken))
      guest = (await db.query.eventGuests.findFirst({ where: and(eq(eventGuests.token, knownGuestToken), eq(eventGuests.siteId, site.id)) })) ?? null;
  } else {
    guest = (await db.query.eventGuests.findFirst({ where: eq(eventGuests.token, token) })) ?? null;
    if (!guest) return null;
    site = await db.query.eventSites.findFirst({ where: and(eq(eventSites.id, guest.siteId), eq(eventSites.status, "PUBLISHED")) });
    if (!site) return null;
    via = "guest";
  }
  const [gifts, media] = await Promise.all([
    db.query.eventGifts.findMany({ where: and(eq(eventGifts.siteId, site.id), eq(eventGifts.active, true)), orderBy: asc(eventGifts.sortOrder) }),
    db.select({ id: eventSiteMedia.id }).from(eventSiteMedia).where(eq(eventSiteMedia.siteId, site.id)).orderBy(asc(eventSiteMedia.sortOrder)),
  ]);
  if (guest && via === "guest" && !guest.openedAt) await db.update(eventGuests).set({ openedAt: new Date() }).where(eq(eventGuests.id, guest.id));
  return { site, guest, via, gifts, media };
}

/** Compatibilidade: link pessoal do convidado. */
export async function guestView(token: string) {
  const v = await inviteView(token);
  return v && v.via === "guest" && v.guest ? { ...v, guest: v.guest } : null;
}

/** Até o fim do prazo (ou do dia da festa, se não houver prazo) o convidado pode mudar a resposta. */
export function rsvpOpen(site: { date: string | null; rsvpDeadline: string | null }, today: string) {
  const limit = site.rsvpDeadline ?? site.date;
  return !limit || today <= limit;
}

export const rsvpSchema = z.object({
  name: z.string().trim().max(80).optional(),
  rsvp: z.enum(["YES", "NO"], { message: "Escolha se você vai ou não" }),
  companions: z.coerce.number().int().min(0).max(SITE_LIMITS.maxCompanions).default(0),
  companionNames: text(300),
  message: text(600),
});

/**
 * Resposta do convidado. Pelo LINK DA FESTA, cria (ou atualiza, se já respondeu) a resposta com aprovação pendente.
 * Pelo LINK PESSOAL, atualiza o convite cadastrado. Devolve o token pessoal (para lembrar quem respondeu).
 */
export async function respondRsvp(token: string, d: z.infer<typeof rsvpSchema>, today: string, knownGuestToken?: string | null): Promise<{ guestToken: string; pending: boolean }> {
  const v = await inviteView(token, knownGuestToken);
  if (!v) throw new BusinessRuleError("Convite não encontrado.");
  if (!rsvpOpen(v.site, today)) throw new BusinessRuleError("O prazo para confirmar presença terminou. Fale direto com os anfitriões.");
  const g = v.guest;
  const limit = g && !g.viaLink ? g.maxCompanions : v.site.maxCompanions;
  const companions = d.rsvp === "YES" ? Math.min(d.companions, limit) : 0;
  const fields = { rsvp: d.rsvp, companions, companionNames: d.rsvp === "YES" && companions ? d.companionNames : null, message: d.message, respondedAt: new Date() };

  if (!g) {
    // primeira resposta pelo link da festa
    const name = (d.name ?? "").trim();
    if (name.length < 2) throw new BusinessRuleError("Informe seu nome completo.");
    const [{ n }] = await db.select({ n: count() }).from(eventGuests).where(eq(eventGuests.siteId, v.site.id));
    if (n >= SITE_LIMITS.guests) throw new BusinessRuleError("A lista desta festa está completa. Fale direto com os anfitriões.");
    const guestToken = newToken();
    await db.insert(eventGuests).values({ siteId: v.site.id, token: guestToken, name, viaLink: true, maxCompanions: v.site.maxCompanions, approval: d.rsvp === "YES" ? "PENDING" : "APPROVED", openedAt: new Date(), ...fields });
    await notify(
      v.site.ownerId,
      "SITE_RSVP",
      d.rsvp === "YES" ? `${name} quer ir à festa` : `${name} não vai à festa`,
      d.rsvp === "YES" ? `${companions ? `Com ${companions} ${companions === 1 ? "acompanhante" : "acompanhantes"}. ` : ""}Aprove a presença em Convidados.` : "Resposta registrada na página do evento.",
      `/painel/paginas/${v.site.id}?aba=convidados`,
    );
    return { guestToken, pending: d.rsvp === "YES" };
  }

  // quem respondeu pelo link e pede MAIS acompanhantes do que o aprovado volta para aprovação
  const needsApproval = g.viaLink && d.rsvp === "YES" && (g.approval !== "APPROVED" || g.rsvp !== "YES" || companions > g.companions);
  const name = g.viaLink && d.name && d.name.trim().length >= 2 ? d.name.trim() : g.name;
  await db.update(eventGuests).set({ ...fields, name, approval: needsApproval ? "PENDING" : g.approval === "DECLINED" && d.rsvp === "NO" ? "DECLINED" : g.viaLink && d.rsvp === "NO" ? "APPROVED" : g.approval }).where(eq(eventGuests.id, g.id));
  if (needsApproval) await notify(v.site.ownerId, "SITE_RSVP", `${name} atualizou a presença`, "Aprove a presença em Convidados.", `/painel/paginas/${v.site.id}?aba=convidados`);
  return { guestToken: g.token, pending: needsApproval || (g.viaLink && g.approval === "PENDING" && d.rsvp === "YES") };
}

export const contributionSchema = z.object({
  giftId: z.string().optional().transform((v) => v || null),
  amount: z.string().min(1, "Informe o valor"),
  guestName: z.string().trim().min(2, "Informe seu nome").max(80),
  message: text(400),
});

/**
 * O convidado envia o presente com o COMPROVANTE do Pix (imagem ou PDF, já validado pela rota).
 * Entra como "com comprovante" (DECLARED) e conta no total; o anfitrião pode marcar "Não recebi".
 */
export async function declareContribution(token: string, d: z.infer<typeof contributionSchema>, receipt: { contentType: string; bytes: Buffer }, knownGuestToken?: string | null) {
  const v = await inviteView(token, knownGuestToken);
  if (!v) throw new BusinessRuleError("Convite não encontrado.");
  if (!v.site.giftsEnabled || !v.site.pixKey) throw new BusinessRuleError("Os anfitriões não ativaram presentes em dinheiro.");
  const gift = d.giftId ? v.gifts.find((g) => g.id === d.giftId) : null;
  if (d.giftId && !gift) throw new BusinessRuleError("Presente não encontrado.");
  const amount = reaisToCents(d.amount);
  if (!amount || amount < 100 || amount > 5_000_000) throw new BusinessRuleError("Informe um valor entre R$ 1 e R$ 50.000.");
  if (v.guest) {
    const [{ n }] = await db.select({ n: count() }).from(giftContributions).where(eq(giftContributions.guestId, v.guest.id));
    if (n >= 20) throw new BusinessRuleError("Você já enviou muitos presentes. Fale direto com os anfitriões.");
  }
  const [{ total }] = await db.select({ total: count() }).from(giftContributions).where(eq(giftContributions.siteId, v.site.id));
  if (total >= 2000) throw new BusinessRuleError("Esta página atingiu o limite de presentes. Fale direto com os anfitriões.");
  await db.transaction(async (tx) => {
    const [c] = await tx
      .insert(giftContributions)
      .values({ siteId: v.site.id, giftId: gift?.id ?? null, guestId: v.guest?.id ?? null, guestName: d.guestName, amount, message: d.message })
      .returning({ id: giftContributions.id });
    await tx.insert(contributionReceipts).values({ contributionId: c.id, contentType: receipt.contentType, bytes: receipt.bytes, size: receipt.bytes.length });
  });
  await notify(v.site.ownerId, "SITE_GIFT", `${d.guestName} enviou um presente`, `${gift?.name ?? "Valor livre"} · comprovante anexado.`, `/painel/paginas/${v.site.id}?aba=presentes`);
}

// ───────────── Painel ─────────────

export async function siteStats(siteId: string) {
  const [[g], [c]] = await Promise.all([
    db
      .select({
        invites: count(),
        opened: sql<number>`count(${eventGuests.openedAt})::int`,
        yes: sql<number>`count(*) filter (where ${eventGuests.rsvp} = 'YES' and ${eventGuests.approval} = 'APPROVED')::int`,
        awaiting: sql<number>`count(*) filter (where ${eventGuests.rsvp} = 'YES' and ${eventGuests.approval} = 'PENDING')::int`,
        no: sql<number>`count(*) filter (where ${eventGuests.rsvp} = 'NO')::int`,
        declined: sql<number>`count(*) filter (where ${eventGuests.approval} = 'DECLINED' and ${eventGuests.rsvp} = 'YES')::int`,
        people: sql<number>`coalesce(sum(case when ${eventGuests.rsvp} = 'YES' and ${eventGuests.approval} = 'APPROVED' then 1 + ${eventGuests.companions} else 0 end), 0)::int`,
        messages: sql<number>`count(${eventGuests.message})::int`,
      })
      .from(eventGuests)
      .where(eq(eventGuests.siteId, siteId)),
    db
      .select({
        received: sql<number>`coalesce(sum(${giftContributions.amount}) filter (where ${giftContributions.status} <> 'CANCELLED'), 0)::int`,
        checked: sql<number>`coalesce(sum(${giftContributions.amount}) filter (where ${giftContributions.status} = 'CONFIRMED'), 0)::int`,
        count: sql<number>`count(*) filter (where ${giftContributions.status} <> 'CANCELLED')::int`,
      })
      .from(giftContributions)
      .where(eq(giftContributions.siteId, siteId)),
  ]);
  return { ...g, pending: g.invites - g.yes - g.awaiting - g.no - g.declined, ...c };
}
