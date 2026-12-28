import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { BusinessRuleError } from "@/lib/quote-rules";
import { clientIp } from "@/server/auth";
import { sniffType } from "@/server/services/media";
import { contributionSchema, declareContribution, guestCookieName, SITE_LIMITS, TOKEN_RE } from "@/server/services/event-sites";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import { sameOrigin } from "@/server/security/origin";

export const maxDuration = 30;
const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

/**
 * POST /api/convite/presente (multipart): token, siteId, giftId, amount, guestName, message, file (comprovante do Pix).
 * Público (convidado sem conta), com limite por IP. O comprovante só é visto pelo anfitrião.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  const rl = await rateLimit(`gift:${await clientIp()}`, LIMITS.guestGift.limit, LIMITS.guestGift.windowMs);
  if (!rl.ok) return NextResponse.json({ error: "Muitos envios seguidos. Aguarde alguns minutos." }, { status: 429 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Envio inválido." }, { status: 400 });
  const token = String(form.get("token") ?? "");
  if (!TOKEN_RE.test(token)) return NextResponse.json({ error: "Convite não encontrado." }, { status: 404 });
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Anexe o comprovante do Pix (foto ou PDF)." }, { status: 400 });
  if (file.size > SITE_LIMITS.receiptBytes) return NextResponse.json({ error: "Comprovante grande demais (máx. 5 MB). Envie um print da tela." }, { status: 413 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniffType(bytes);
  if (!type || !RECEIPT_TYPES.includes(type)) return NextResponse.json({ error: "Envie o comprovante como imagem (JPG, PNG ou WebP) ou PDF." }, { status: 415 });
  const siteId = String(form.get("siteId") ?? "");
  const known = siteId ? (await cookies()).get(guestCookieName(siteId))?.value : undefined;
  try {
    const d = contributionSchema.parse({
      giftId: String(form.get("giftId") ?? ""),
      amount: String(form.get("amount") ?? ""),
      guestName: String(form.get("guestName") ?? ""),
      message: String(form.get("message") ?? ""),
    });
    await declareContribution(token, d, { contentType: type, bytes }, known);
  } catch (e) {
    if (e instanceof BusinessRuleError) return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof z.ZodError) return NextResponse.json({ error: e.issues[0].message }, { status: 400 });
    throw e;
  }
  return NextResponse.json({ ok: "Obrigado! Os anfitriões recebem o seu presente com o comprovante." });
}
