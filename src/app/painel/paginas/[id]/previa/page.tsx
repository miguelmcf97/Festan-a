import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { SiteView } from "@/components/event-site/site-view";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { eventGifts, eventSiteMedia, eventSites } from "@/server/db/schema";
import { getT } from "@/server/i18n";
import { todayRio } from "@/server/services/agenda";

export const metadata: Metadata = { title: "Prévia da página", robots: { index: false } };

/** Prévia: o anfitrião vê a página como o convidado (sem responder nem presentear). */
export default async function SitePreview({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(["CONSUMER"], "/painel/paginas");
  const { id } = await params;
  const { lang, t } = await getT();
  const site = await db.query.eventSites.findFirst({ where: and(eq(eventSites.id, id), eq(eventSites.ownerId, user.id)) });
  if (!site) notFound();
  const [gifts, media] = await Promise.all([
    db.query.eventGifts.findMany({ where: and(eq(eventGifts.siteId, id), eq(eventGifts.active, true)), orderBy: asc(eventGifts.sortOrder) }),
    db.select({ id: eventSiteMedia.id }).from(eventSiteMedia).where(eq(eventSiteMedia.siteId, id)).orderBy(asc(eventSiteMedia.sortOrder)),
  ]);
  return (
    <>
      <div className="sticky top-0 z-30 h-11 flex items-center justify-between gap-3 bg-ink px-4 py-2 text-sm text-white">
        <Link href={`/painel/paginas/${id}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold"><ArrowLeft className="size-4" aria-hidden />{t("Voltar para a edição", "Back to editing")}</Link>
        <span className="text-white/80">{site.status === "PUBLISHED" ? t("Prévia · publicada", "Preview · published") : t("Prévia · rascunho", "Preview · draft")}</span>
      </div>
      {media.length === 0 && (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-maracuja-soft px-4 py-2 text-center text-sm text-ink">
          {t("Sua página ainda não tem fotos. A capa deixa o convite muito mais bonito.", "Your page has no photos yet. A cover makes the invitation much nicer.")}
          <Link href={`/painel/paginas/${id}?aba=pagina#fotos`} className="inline-flex min-h-10 items-center font-semibold underline">{t("Adicionar fotos", "Add photos")}</Link>
        </div>
      )}
      <div style={{ ["--pg-top" as string]: "2.75rem" }}>
        <SiteView site={site} gifts={gifts} photos={media.map((m) => `/api/paginas/midia/${m.id}`)} guest={null} mode="preview" token={null} rsvpOpen today={todayRio()} lang={lang} t={t} />
      </div>
    </>
  );
}
