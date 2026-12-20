"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { BusinessRuleError } from "@/lib/quote-rules";
import { audit, requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { eventSiteMedia } from "@/server/db/schema";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import {
  addGift, addGuests, createSite, decideGuest, deleteSite, resetInviteLink, setMaxCompanions, giftSchema, mySite, parseGuestLines, pixSchema, removeGift, removeGuest, resetGuestLink,
  setContributionStatus, setPublished, siteSchema, SITE_LIMITS, updateGiftSettings, updateGuest, updateSite,
} from "@/server/services/event-sites";

type R = { error?: string } | undefined;
const base = (id: string, aba?: string) => `/painel/paginas/${id}${aba ? `?aba=${aba}` : ""}`;
const sid = (fd: FormData) => z.string().min(1).parse(fd.get("siteId"));

async function host() {
  const u = await requireUser(["CONSUMER"], "/painel/paginas");
  const rl = await rateLimit(`site:${u.id}`, LIMITS.siteWrite.limit, LIMITS.siteWrite.windowMs);
  if (!rl.ok) throw new BusinessRuleError("Muitas alterações seguidas. Aguarde alguns minutos.");
  return u;
}

/** Ações de formulário longo: devolvem { error } para não perder o que foi digitado. */
async function guarded(fn: () => Promise<string>): Promise<R> {
  let to: string;
  try {
    to = await fn();
  } catch (e) {
    if (e instanceof BusinessRuleError) return { error: e.message };
    if (e instanceof z.ZodError) return { error: e.issues[0].message };
    throw e;
  }
  revalidatePath(to.split("?")[0]);
  redirect(to);
}

/** Ações de um botão: voltam com ?ok= / ?erro=. */
async function quick(back: string, fn: () => Promise<string>) {
  let msg: string;
  try {
    msg = await fn();
  } catch (e) {
    if (e instanceof BusinessRuleError || e instanceof z.ZodError) {
      const m = e instanceof z.ZodError ? e.issues[0].message : e.message;
      redirect(`${back}${back.includes("?") ? "&" : "?"}erro=${encodeURIComponent(m)}`);
    }
    throw e;
  }
  revalidatePath(back.split("?")[0]);
  redirect(`${back}${back.includes("?") ? "&" : "?"}ok=${encodeURIComponent(msg)}`);
}

const ok = (path: string, msg: string) => `${path}${path.includes("?") ? "&" : "?"}ok=${encodeURIComponent(msg)}`;

export async function createSiteAction(_: R, fd: FormData): Promise<R> {
  return guarded(async () => {
    const u = await host();
    const s = await createSite(u.id, { title: String(fd.get("title") ?? ""), eventId: String(fd.get("eventId") ?? "") || null, template: String(fd.get("template") ?? "") || null });
    await audit(u.id, "site.create", "event_site", s.id);
    return ok(base(s.id, "pagina"), "Página criada. Complete as informações e publique quando quiser.");
  });
}

export async function updateSiteAction(_: R, fd: FormData): Promise<R> {
  return guarded(async () => {
    const u = await host();
    const id = sid(fd);
    const d = siteSchema.parse({
      ...Object.fromEntries(["title", "hosts", "story", "date", "time", "venueName", "venueAddress", "dressCode", "template", "theme", "rsvpDeadline", "schedule"].map((k) => [k, String(fd.get(k) ?? "")])),
      videos: fd.getAll("videos").map(String),
    });
    await updateSite(u.id, id, d);
    return ok(base(id, "pagina"), "Página salva.");
  });
}

export async function giftSettingsAction(_: R, fd: FormData): Promise<R> {
  return guarded(async () => {
    const u = await host();
    const id = sid(fd);
    const d = pixSchema.parse({
      giftsEnabled: fd.get("giftsEnabled") === "on",
      giftsIntro: String(fd.get("giftsIntro") ?? ""),
      pixKey: String(fd.get("pixKey") ?? ""),
      pixName: String(fd.get("pixName") ?? ""),
      pixCity: String(fd.get("pixCity") ?? ""),
    });
    await updateGiftSettings(u.id, id, d);
    return ok(base(id, "presentes"), "Presentes salvos.");
  });
}

export async function addGiftAction(_: R, fd: FormData): Promise<R> {
  return guarded(async () => {
    const u = await host();
    const id = sid(fd);
    await addGift(u.id, id, giftSchema.parse({ name: String(fd.get("name") ?? ""), description: String(fd.get("description") ?? ""), amount: String(fd.get("amount") ?? "") || undefined }));
    return ok(base(id, "presentes"), "Presente adicionado.");
  });
}

export async function addGuestsAction(_: R, fd: FormData): Promise<R> {
  return guarded(async () => {
    const u = await host();
    const id = sid(fd);
    const n = await addGuests(u.id, id, parseGuestLines(String(fd.get("guests") ?? "")));
    return ok(base(id, "convidados"), n === 1 ? "1 convite criado." : `${n} convites criados.`);
  });
}

export async function publishAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  const publish = fd.get("publish") === "1";
  await quick(base(id), async () => {
    await setPublished(u.id, id, publish);
    await audit(u.id, publish ? "site.publish" : "site.unpublish", "event_site", id);
    return publish ? "Página publicada. Agora é só enviar os convites." : "Página voltou para rascunho. Os links dos convidados param de abrir.";
  });
}

export async function deleteSiteAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  if (fd.get("confirm") !== "on") redirect(`${base(id, "pagina")}&erro=${encodeURIComponent("Marque a confirmação para apagar a página.")}`);
  await deleteSite(u.id, id);
  await audit(u.id, "site.delete", "event_site", id);
  revalidatePath("/painel/paginas");
  redirect(`/painel/paginas?ok=${encodeURIComponent("Página apagada, com convidados, presentes e fotos.")}`);
}

export async function updateGuestAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  await quick(base(id, "convidados"), async () => {
    const d = z
      .object({ name: z.string().trim().min(2, "Nome muito curto").max(80), maxCompanions: z.coerce.number().int().min(0).max(SITE_LIMITS.maxCompanions), groupName: z.string().trim().max(40).optional().transform((v) => v || null) })
      .parse({ name: fd.get("name"), maxCompanions: fd.get("maxCompanions"), groupName: String(fd.get("groupName") ?? "") });
    await updateGuest(u.id, id, String(fd.get("guestId")), d);
    return "Convidado atualizado.";
  });
}

export async function removeGuestAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  await quick(base(id, "convidados"), async () => {
    await removeGuest(u.id, id, String(fd.get("guestId")));
    return "Convite removido. O link dele parou de funcionar.";
  });
}

export async function resetGuestLinkAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  await quick(base(id, "convidados"), async () => {
    await resetGuestLink(u.id, id, String(fd.get("guestId")));
    return "Link trocado. Envie o novo link; o antigo parou de funcionar.";
  });
}

export async function removeGiftAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  await quick(base(id, "presentes"), async () => {
    await removeGift(u.id, id, String(fd.get("giftId")));
    return "Presente removido.";
  });
}

export async function contributionAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  const status = z.enum(["CONFIRMED", "CANCELLED", "DECLARED"]).parse(fd.get("status"));
  await quick(base(id, "presentes"), async () => {
    await setContributionStatus(u.id, id, String(fd.get("contributionId")), status);
    return status === "CONFIRMED" ? "Recebimento confirmado." : status === "CANCELLED" ? "Presente desconsiderado (não entra no total)." : "Voltou para informado pelo convidado.";
  });
}

export async function removeSitePhotoAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  await quick(base(id, "pagina"), async () => {
    await mySite(u.id, id);
    await db.delete(eventSiteMedia).where(and(eq(eventSiteMedia.id, String(fd.get("mediaId"))), eq(eventSiteMedia.siteId, id)));
    return "Foto removida.";
  });
}

/** Leva a foto escolhida para o início (vira a capa). */
export async function coverPhotoAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  await quick(base(id, "pagina"), async () => {
    await mySite(u.id, id);
    const min = sql<number>`(select coalesce(min(sort_order), 0) - 1 from event_site_media where site_id = ${id})`;
    await db.update(eventSiteMedia).set({ sortOrder: min }).where(and(eq(eventSiteMedia.id, String(fd.get("mediaId"))), eq(eventSiteMedia.siteId, id)));
    return "Capa trocada.";
  });
}


export async function decideGuestAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  const decision = z.enum(["APPROVED", "DECLINED", "PENDING"]).parse(fd.get("decision"));
  // "Para aprovar" é o filtro padrão enquanto houver pendentes; sem pendentes, a tela mostra todos
  const filtro = String(fd.get("filtro") ?? "").replace(/^aprovar$/, "");
  await quick(`${base(id, "convidados")}${filtro ? `&filtro=${filtro}` : ""}`, async () => {
    const c = fd.get("companions");
    await decideGuest(u.id, id, String(fd.get("guestId")), decision, c == null ? undefined : Number(c));
    return decision === "APPROVED" ? "Presença aprovada." : decision === "DECLINED" ? "Presença não aprovada. O convidado vê um aviso gentil na página." : "Voltou para aguardando aprovação.";
  });
}

export async function resetInviteLinkAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  await quick(base(id, "convidados"), async () => {
    await resetInviteLink(u.id, id);
    return "Link da festa trocado. Envie o novo; o antigo parou de funcionar.";
  });
}

export async function maxCompanionsAction(fd: FormData) {
  const u = await host();
  const id = sid(fd);
  await quick(base(id, "convidados"), async () => {
    await setMaxCompanions(u.id, id, Number(fd.get("maxCompanions") ?? 0));
    return "Limite de acompanhantes salvo.";
  });
}
