import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";
import { providerMedia, providers } from "@/server/db/schema";
import { publicProviderWhere } from "@/server/services/providers";

/**
 * GET /api/midia/{id}
 * - Foto: pública se o fornecedor estiver visível no catálogo; senão, só o dono e o admin.
 * - Documento: só o dono e o admin (nunca público). Sem cache compartilhado.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await db.query.providerMedia.findFirst({ where: eq(providerMedia.id, id) });
  if (!m) return new Response("Não encontrado", { status: 404 });

  let allowed = false;
  let isPublic = false;
  if (m.kind === "PHOTO") {
    const pub = await db.query.providers.findFirst({ where: and(eq(providers.id, m.providerId), publicProviderWhere()), columns: { id: true } });
    allowed = isPublic = Boolean(pub);
  }
  if (!allowed) {
    const user = await getCurrentUser();
    if (user?.role === "ADMIN") allowed = true;
    else if (user?.role === "PROVIDER") {
      const own = await db.query.providers.findFirst({ where: and(eq(providers.id, m.providerId), eq(providers.ownerId, user.id)), columns: { id: true } });
      allowed = Boolean(own);
    }
  }
  if (!allowed) return new Response("Não encontrado", { status: 404 });

  const ext = m.contentType === "application/pdf" ? "pdf" : m.contentType.split("/")[1];
  return new Response(new Uint8Array(m.bytes), {
    headers: {
      "Content-Type": m.contentType,
      "Content-Length": String(m.size),
      "Content-Disposition": `inline; filename="${m.kind === "DOCUMENT" ? "documento" : "foto"}-${m.id.slice(0, 8)}.${ext}"`,
      "Cache-Control": isPublic ? "public, max-age=86400" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
