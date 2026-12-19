"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { BusinessRuleError } from "@/lib/quote-rules";
import { clientIp } from "@/server/auth";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import { todayRio } from "@/server/services/agenda";
import { contributionSchema, declareContribution, respondRsvp, rsvpSchema } from "@/server/services/event-sites";

export type GuestResult = { ok?: string; error?: string } | undefined;

const token = (fd: FormData) => String(fd.get("token") ?? "");

async function run(key: string, limit: { limit: number; windowMs: number }, fn: () => Promise<string>): Promise<GuestResult> {
  const rl = await rateLimit(`${key}:${await clientIp()}`, limit.limit, limit.windowMs);
  if (!rl.ok) return { error: "Muitas tentativas seguidas. Aguarde alguns minutos." };
  try {
    return { ok: await fn() };
  } catch (e) {
    if (e instanceof BusinessRuleError) return { error: e.message };
    if (e instanceof z.ZodError) return { error: e.issues[0].message };
    throw e;
  }
}

/** Convidado confirma (ou não) presença pelo link pessoal. Pode mudar a resposta até o prazo. */
export async function rsvpAction(_: GuestResult, fd: FormData): Promise<GuestResult> {
  return run("rsvp", LIMITS.guestRsvp, async () => {
    const d = rsvpSchema.parse({ rsvp: fd.get("rsvp") ?? undefined, companions: fd.get("companions") ?? 0, companionNames: String(fd.get("companionNames") ?? ""), message: String(fd.get("message") ?? "") });
    await respondRsvp(token(fd), d, todayRio());
    revalidatePath(`/convite/${token(fd)}`);
    return d.rsvp === "YES" ? "Presença confirmada! Os anfitriões já sabem." : "Resposta enviada. Obrigado por avisar.";
  });
}

/** Convidado informa que fez o Pix do presente (o anfitrião confere no extrato e confirma). */
export async function giftAction(_: GuestResult, fd: FormData): Promise<GuestResult> {
  return run("gift", LIMITS.guestGift, async () => {
    const d = contributionSchema.parse({ giftId: String(fd.get("giftId") ?? ""), amount: String(fd.get("amount") ?? ""), guestName: String(fd.get("guestName") ?? ""), message: String(fd.get("message") ?? "") });
    await declareContribution(token(fd), d);
    return "Obrigado! Os anfitriões vão receber o seu carinho.";
  });
}
