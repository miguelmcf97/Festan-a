import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";
import { contributionReceipts, eventSites, giftContributions } from "@/server/db/schema";

/** GET /api/paginas/comprovante/{contributionId}: comprovante do Pix, só para o anfitrião da página. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("Não encontrado", { status: 404 });
  const [r] = await db
    .select({ contentType: contributionReceipts.contentType, bytes: contributionReceipts.bytes, size: contributionReceipts.size })
    .from(contributionReceipts)
    .innerJoin(giftContributions, eq(giftContributions.id, contributionReceipts.contributionId))
    .innerJoin(eventSites, eq(eventSites.id, giftContributions.siteId))
    .where(and(eq(contributionReceipts.contributionId, id), eq(eventSites.ownerId, user.id)))
    .limit(1);
  if (!r) return new Response("Não encontrado", { status: 404 });
  return new Response(new Uint8Array(r.bytes), {
    headers: {
      "Content-Type": r.contentType,
      "Content-Length": String(r.size),
      "Content-Disposition": `inline; filename="comprovante-pix.${r.contentType === "application/pdf" ? "pdf" : r.contentType.split("/")[1]}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
    },
  });
}
