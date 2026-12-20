import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";
import { eventGuests, eventSiteMedia, eventSites } from "@/server/db/schema";

/**
 * GET /api/paginas/midia/{id}?t={token}
 * Foto da página do evento: o anfitrião (sessão) ou quem tem o link da festa ou um link pessoal de página publicada.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = new URL(req.url).searchParams.get("t");
  const m = await db.query.eventSiteMedia.findFirst({ where: eq(eventSiteMedia.id, id) });
  if (!m) return new Response("Não encontrado", { status: 404 });
  let allowed = false;
  if (token && /^[A-Za-z0-9_-]{16,40}$/.test(token)) {
    const g = await db
      .select({ id: eventGuests.id })
      .from(eventGuests)
      .innerJoin(eventSites, eq(eventSites.id, eventGuests.siteId))
      .where(and(eq(eventGuests.token, token), eq(eventGuests.siteId, m.siteId), eq(eventSites.status, "PUBLISHED")))
      .limit(1);
    const site = g.length ? null : await db.query.eventSites.findFirst({ where: and(eq(eventSites.id, m.siteId), eq(eventSites.inviteToken, token), eq(eventSites.status, "PUBLISHED")), columns: { id: true } });
    allowed = g.length > 0 || Boolean(site);
  }
  if (!allowed) {
    const user = await getCurrentUser();
    if (user) {
      const own = await db.query.eventSites.findFirst({ where: and(eq(eventSites.id, m.siteId), eq(eventSites.ownerId, user.id)), columns: { id: true } });
      allowed = Boolean(own);
    }
  }
  if (!allowed) return new Response("Não encontrado", { status: 404 });
  return new Response(new Uint8Array(m.bytes), {
    headers: {
      "Content-Type": m.contentType,
      "Content-Length": String(m.size),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
