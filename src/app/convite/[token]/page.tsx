import type { Metadata } from "next";
import Link from "next/link";
import { SiteView } from "@/components/event-site/site-view";
import { getT } from "@/server/i18n";
import { todayRio } from "@/server/services/agenda";
import { guestView, rsvpOpen } from "@/server/services/event-sites";
import { giftAction, rsvpAction } from "./actions";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const v = await guestView((await params).token).catch(() => null);
  return { title: v ? v.site.title : "Convite", robots: { index: false, follow: false } };
}

/** Convite pessoal: só abre com o link do convidado e com a página publicada. */
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { lang, t } = await getT();
  const v = await guestView(token);
  if (!v)
    return (
      <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-6 text-center">
        <div>
          <p className="font-display text-2xl font-extrabold">plan<span className="text-pitanga">fest</span></p>
          <h1 className="mt-6 text-2xl font-bold">{t("Convite indisponível", "Invitation unavailable")}</h1>
          <p className="mt-2 text-ink-soft">{t("Este link não abre agora: a página pode estar em edição, o link pode ter sido trocado ou o endereço está incompleto. Fale com quem convidou você.", "This link doesn't open right now: the page may be in edit mode, the link may have been replaced, or the address is incomplete. Talk to whoever invited you.")}</p>
          <Link href="/" className="mt-6 inline-block font-semibold underline">{t("Conhecer a Planfest", "Discover Planfest")}</Link>
        </div>
      </div>
    );
  return (
    <SiteView
      site={v.site}
      gifts={v.gifts}
      photos={v.media.map((m) => `/api/paginas/midia/${m.id}?t=${encodeURIComponent(token)}`)}
      guest={v.guest}
      rsvpOpen={rsvpOpen(v.site, todayRio())}
      actions={{ rsvp: rsvpAction, gift: giftAction }}
      lang={lang}
      t={t}
    />
  );
}
