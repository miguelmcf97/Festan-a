import { NextResponse } from "next/server";
import { and, count, eq, max } from "drizzle-orm";
import { audit, getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";
import { eventSiteMedia, eventSites } from "@/server/db/schema";
import { getT } from "@/server/i18n";
import { MEDIA_LIMITS, sniffType } from "@/server/services/media";
import { SITE_LIMITS } from "@/server/services/event-sites";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import { sameOrigin } from "@/server/security/origin";

export const maxDuration = 30;

/** POST /api/paginas/midia (multipart: siteId, file) — foto da página do evento, só o anfitrião. */
export async function POST(req: Request) {
  const { t } = await getT();
  if (!sameOrigin(req)) return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user || user.role !== "CONSUMER") return NextResponse.json({ error: t("Entre com sua conta.", "Sign in to your account.") }, { status: 401 });
  const rl = await rateLimit(`media:${user.id}`, LIMITS.mediaUpload.limit, LIMITS.mediaUpload.windowMs);
  if (!rl.ok) return NextResponse.json({ error: t("Muitos envios seguidos. Tente de novo em alguns minutos.", "Too many uploads in a row. Try again in a few minutes.") }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const siteId = String(form?.get("siteId") ?? "");
  const site = siteId ? await db.query.eventSites.findFirst({ where: and(eq(eventSites.id, siteId), eq(eventSites.ownerId, user.id)), columns: { id: true } }) : null;
  if (!site) return NextResponse.json({ error: t("Página não encontrada.", "Page not found.") }, { status: 404 });
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: t("Escolha uma foto.", "Choose a photo.") }, { status: 400 });
  if (file.size > MEDIA_LIMITS.PHOTO.maxBytes) return NextResponse.json({ error: t("Foto grande demais (máx. 2,5 MB).", "Photo too large (max. 2.5 MB).") }, { status: 413 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniffType(bytes);
  if (!type || !(MEDIA_LIMITS.PHOTO.types as readonly string[]).includes(type)) return NextResponse.json({ error: t("Envie uma foto em JPG, PNG ou WebP.", "Upload a JPG, PNG or WebP photo.") }, { status: 415 });
  const [{ n, last }] = await db.select({ n: count(), last: max(eventSiteMedia.sortOrder) }).from(eventSiteMedia).where(eq(eventSiteMedia.siteId, site.id));
  if (n >= SITE_LIMITS.photos) return NextResponse.json({ error: t(`A página já tem ${SITE_LIMITS.photos} fotos. Remova uma para enviar outra.`, `The page already has ${SITE_LIMITS.photos} photos. Remove one to upload another.`) }, { status: 400 });
  const [row] = await db.insert(eventSiteMedia).values({ siteId: site.id, contentType: type, bytes, size: bytes.length, sortOrder: (last ?? -1) + 1 }).returning({ id: eventSiteMedia.id });
  await audit(user.id, "site.media", "event_site", site.id, { mediaId: row.id, size: bytes.length });
  return NextResponse.json({ ok: true, id: row.id });
}
