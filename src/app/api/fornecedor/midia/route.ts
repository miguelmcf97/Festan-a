import { NextResponse } from "next/server";
import { and, count, eq, max } from "drizzle-orm";
import { audit, getCurrentUser } from "@/server/auth";
import { db } from "@/server/db";
import { providerMedia } from "@/server/db/schema";
import { getT } from "@/server/i18n";
import { MEDIA_LIMITS, mediaUrl, sniffType } from "@/server/services/media";
import { MAX_PROVIDER_PHOTOS, myProvider } from "@/server/services/providers";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import { sameOrigin } from "@/server/security/origin";

export const maxDuration = 30;

/**
 * POST /api/fornecedor/midia (multipart: file, kind=PHOTO|DOCUMENT)
 * Fotos chegam já reduzidas pelo navegador (≤ 1600 px). Documento: PDF ou imagem, visível só ao dono e ao admin.
 * Rota em vez de Server Action porque o limite padrão de corpo das ações (1 MB) é pequeno para fotos.
 */
export async function POST(req: Request) {
  const { t } = await getT();
  if (!sameOrigin(req)) return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user || user.role !== "PROVIDER") return NextResponse.json({ error: t("Entre com sua conta de fornecedor.", "Sign in with your vendor account.") }, { status: 401 });
  const prov = await myProvider(user.id);
  if (!prov) return NextResponse.json({ error: t("Cadastre sua empresa primeiro.", "Register your business first.") }, { status: 400 });
  const rl = await rateLimit(`media:${user.id}`, LIMITS.mediaUpload.limit, LIMITS.mediaUpload.windowMs);
  if (!rl.ok) return NextResponse.json({ error: t("Muitos envios seguidos. Tente de novo em alguns minutos.", "Too many uploads in a row. Try again in a few minutes.") }, { status: 429 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const kind = form?.get("kind") === "DOCUMENT" ? "DOCUMENT" : "PHOTO";
  if (!(file instanceof File)) return NextResponse.json({ error: t("Escolha um arquivo.", "Choose a file.") }, { status: 400 });
  const limits = MEDIA_LIMITS[kind];
  if (file.size > limits.maxBytes)
    return NextResponse.json({ error: t(`Arquivo grande demais (máx. ${Math.round(limits.maxBytes / 1_000_000)} MB).`, `File too large (max. ${Math.round(limits.maxBytes / 1_000_000)} MB).`) }, { status: 413 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniffType(bytes);
  if (!type || !(limits.types as readonly string[]).includes(type))
    return NextResponse.json({ error: kind === "PHOTO" ? t("Envie uma foto em JPG, PNG ou WebP.", "Upload a JPG, PNG or WebP photo.") : t("Envie o documento em PDF, JPG ou PNG.", "Upload the document as PDF, JPG or PNG.") }, { status: 415 });

  const [{ n, last }] = await db
    .select({ n: count(), last: max(providerMedia.sortOrder) })
    .from(providerMedia)
    .where(and(eq(providerMedia.providerId, prov.id), eq(providerMedia.kind, kind)));
  if (kind === "PHOTO" && n >= MAX_PROVIDER_PHOTOS)
    return NextResponse.json({ error: t(`Você já tem ${MAX_PROVIDER_PHOTOS} fotos. Remova uma para enviar outra.`, `You already have ${MAX_PROVIDER_PHOTOS} photos. Remove one to upload another.`) }, { status: 400 });
  if (kind === "DOCUMENT" && n >= 3)
    return NextResponse.json({ error: t("Você já enviou 3 documentos. Remova um para enviar outro.", "You already uploaded 3 documents. Remove one to upload another.") }, { status: 400 });

  const caption = String(form?.get("caption") ?? "").trim().slice(0, 120) || null;
  const [row] = await db
    .insert(providerMedia)
    .values({ providerId: prov.id, kind, contentType: type, bytes, size: bytes.length, fileName: file.name.slice(0, 120) || null, caption, sortOrder: (last ?? -1) + 1 })
    .returning({ id: providerMedia.id });
  await audit(user.id, `provider.media.${kind.toLowerCase()}`, "provider", prov.id, { mediaId: row.id, size: bytes.length });
  return NextResponse.json({ ok: true, id: row.id, url: mediaUrl(row.id) });
}
