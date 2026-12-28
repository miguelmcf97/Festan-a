"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { BusinessRuleError } from "@/lib/quote-rules";
import { clientIp } from "@/server/auth";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import { todayRio } from "@/server/services/agenda";
import { guestCookieName, respondRsvp, rsvpSchema, TOKEN_RE } from "@/server/services/event-sites";

export type GuestResult = { ok?: string; error?: string; guestToken?: string } | undefined;

/**
 * Convidado responde pelo link da festa ou pelo link pessoal.
 * Pelo link da festa, um cookie (só deste site, 6 meses) lembra quem respondeu, para poder mudar a resposta e
 * enviar presentes sem digitar o nome de novo.
 */
export async function rsvpAction(_: GuestResult, fd: FormData): Promise<GuestResult> {
  const token = String(fd.get("token") ?? "");
  if (String(fd.get("website") ?? "")) return { ok: "Resposta enviada." }; // campo-isca contra robôs
  const rl = await rateLimit(`rsvp:${await clientIp()}`, LIMITS.guestRsvp.limit, LIMITS.guestRsvp.windowMs);
  if (!rl.ok) return { error: "Muitas tentativas seguidas. Aguarde alguns minutos." };
  if (!TOKEN_RE.test(token)) return { error: "Convite não encontrado." };
  const jar = await cookies();
  const siteId = String(fd.get("siteId") ?? "");
  const known = siteId ? jar.get(guestCookieName(siteId))?.value : undefined;
  try {
    const d = rsvpSchema.parse({
      name: String(fd.get("name") ?? "") || undefined,
      rsvp: fd.get("rsvp") ?? undefined,
      companions: fd.get("companions") ?? 0,
      companionNames: String(fd.get("companionNames") ?? ""),
      message: String(fd.get("message") ?? ""),
    });
    const r = await respondRsvp(token, d, todayRio(), known);
    if (siteId) jar.set(guestCookieName(siteId), r.guestToken, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 180 });
    revalidatePath(`/convite/${token}`);
    return {
      guestToken: r.guestToken,
      ok: d.rsvp === "NO" ? "Resposta enviada. Obrigado por avisar." : r.pending ? "Recebemos sua resposta! Os anfitriões vão confirmar sua presença." : "Presença confirmada! Os anfitriões já sabem.",
    };
  } catch (e) {
    if (e instanceof BusinessRuleError) return { error: e.message };
    if (e instanceof z.ZodError) return { error: e.issues[0].message };
    throw e;
  }
}
