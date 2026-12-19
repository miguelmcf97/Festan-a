import { CalendarDays, Clock, MapPin, Shirt } from "lucide-react";
import type { GuestResult } from "@/app/convite/[token]/actions";
import { formatDate } from "@/lib/format";
import type { Lang, T } from "@/lib/i18n";
import { themeOf } from "@/server/services/event-sites";
import { GiftPix } from "./gift-pix";
import { RsvpForm } from "./rsvp-form";

type Site = {
  title: string; hosts: string | null; story: string | null; date: string | null; time: string | null; venueName: string | null; venueAddress: string | null;
  dressCode: string | null; theme: string; rsvpDeadline: string | null; giftsEnabled: boolean; giftsIntro: string | null; pixKey: string | null; pixName: string | null; pixCity: string | null;
};
type Guest = { name: string; token: string; maxCompanions: number; rsvp: "PENDING" | "YES" | "NO"; companions: number; companionNames: string | null; message: string | null };

const weekday = (d: string, lang: Lang) => new Date(`${d}T12:00:00`).toLocaleDateString(lang === "en" ? "en-US" : "pt-BR", { weekday: "long", timeZone: "America/Sao_Paulo" });

/**
 * A página do evento como o convidado vê. Usada no convite (/convite/{token}) e na prévia do anfitrião.
 * O conteúdo é do anfitrião; os rótulos seguem o idioma de quem visita.
 */
export function SiteView({
  site, gifts, photos, guest, rsvpOpen, actions, lang, t, preview = false,
}: {
  site: Site;
  gifts: { id: string; name: string; description: string | null; amount: number | null }[];
  photos: string[];
  guest: Guest | null;
  rsvpOpen: boolean;
  actions?: { rsvp: (p: GuestResult, fd: FormData) => Promise<GuestResult>; gift: (p: GuestResult, fd: FormData) => Promise<GuestResult> };
  lang: Lang;
  t: T;
  preview?: boolean;
}) {
  const th = themeOf(site.theme);
  const [cover, ...gallery] = photos;
  const mapUrl = site.venueAddress ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([site.venueName, site.venueAddress].filter(Boolean).join(", "))}` : null;
  const showGifts = site.giftsEnabled && Boolean(site.pixKey);

  return (
    <div style={{ background: th.bg, color: th.ink }} className="min-h-dvh pb-16">
      <header className="relative">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" className="h-[42vh] max-h-[460px] min-h-56 w-full object-cover" />
        ) : (
          <div className="h-40 w-full sm:h-56" style={{ background: th.accent }} aria-hidden />
        )}
        <div className="relative z-10 mx-auto -mt-16 max-w-2xl px-4">
          <div className="rounded-3xl p-6 shadow-lg sm:p-8" style={{ background: th.bg }}>
            {guest && <p className="text-sm font-semibold" style={{ color: th.accent }}>{t(`${guest.name.split(" ")[0]}, você está convidado(a)!`, `${guest.name.split(" ")[0]}, you're invited!`)}</p>}
            <h1 className="mt-1 font-display text-[2rem] font-extrabold leading-tight sm:text-5xl">{site.title}</h1>
            {site.hosts && <p className="mt-2 text-lg opacity-80">{t("Com carinho,", "With love,")} {site.hosts}</p>}
            <ul className="mt-5 space-y-2 text-[0.95rem]">
              {site.date && (
                <li className="flex items-start gap-2"><CalendarDays className="mt-0.5 size-5 shrink-0" style={{ color: th.accent }} aria-hidden /><span><span className="capitalize">{weekday(site.date, lang)}</span>, {formatDate(site.date, lang)}</span></li>
              )}
              {site.time && <li className="flex items-start gap-2"><Clock className="mt-0.5 size-5 shrink-0" style={{ color: th.accent }} aria-hidden />{site.time}</li>}
              {(site.venueName || site.venueAddress) && (
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-5 shrink-0" style={{ color: th.accent }} aria-hidden />
                  <span>
                    {site.venueName && <span className="block font-semibold">{site.venueName}</span>}
                    {site.venueAddress && <span className="block">{site.venueAddress}</span>}
                    {mapUrl && <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center font-semibold underline underline-offset-4" style={{ color: th.accent }}>{t("Ver no mapa", "See on the map")}</a>}
                  </span>
                </li>
              )}
              {site.dressCode && <li className="flex items-start gap-2"><Shirt className="mt-0.5 size-5 shrink-0" style={{ color: th.accent }} aria-hidden />{t("Traje:", "Dress code:")} {site.dressCode}</li>}
            </ul>
          </div>
        </div>
      </header>

      <main className="mx-auto mt-8 max-w-2xl space-y-10 px-4">
        {site.story && (
          <section aria-labelledby="historia">
            <h2 id="historia" className="font-display text-2xl font-bold">{t("Nossa história", "Our story")}</h2>
            <p className="mt-2 whitespace-pre-line text-[1.05rem] leading-relaxed">{site.story}</p>
          </section>
        )}

        {gallery.length > 0 && (
          <section aria-label={t("Fotos", "Photos")}>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {gallery.map((src, i) => (
                <li key={src}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={t(`Foto ${i + 2}`, `Photo ${i + 2}`)} loading="lazy" className="aspect-square w-full rounded-2xl object-cover" />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="presenca" className="rounded-3xl p-5 sm:p-6" style={{ background: `${th.accent}1A` }}>
          <h2 id="presenca" className="font-display text-2xl font-bold">{t("Confirme sua presença", "RSVP")}</h2>
          <div className="mt-3">
            {guest && actions ? (
              <RsvpForm action={actions.rsvp} token={guest.token} guest={guest} open={rsvpOpen} accent={th.accent} deadlineLabel={site.rsvpDeadline ? formatDate(site.rsvpDeadline, lang) : null} />
            ) : (
              <p className="rounded-2xl bg-white/70 p-4 text-sm">{t("Prévia: cada convidado confirma aqui, pelo link pessoal, com acompanhantes e mensagem.", "Preview: each guest confirms here, through their personal link, with plus-ones and a message.")}</p>
            )}
          </div>
        </section>

        {showGifts && (
          <section aria-labelledby="presentes">
            <h2 id="presentes" className="font-display text-2xl font-bold">{t("Presentes", "Gifts")}</h2>
            <p className="mt-1 whitespace-pre-line opacity-85">{site.giftsIntro ?? t("Sua presença é o melhor presente. Se quiser nos presentear, escolha uma opção abaixo: o valor vai por Pix, direto para nós.", "Your presence is the best gift. If you'd like to give something, pick an option below: it goes by Pix, straight to us.")}</p>
            <div className="mt-4">
              <GiftPix gifts={gifts} pix={{ key: site.pixKey!, name: site.pixName ?? "", city: site.pixCity ?? "" }} action={actions?.gift} token={guest?.token} guestName={guest?.name} accent={th.accent} preview={preview} />
            </div>
          </section>
        )}

        <footer className="pt-6 text-center text-xs opacity-70">
          {t("Página criada na", "Page made with")} <a href="/" className="font-semibold underline">Planfest</a>
          {guest && <span className="block">{t("Este convite é pessoal. Por favor, não compartilhe o link.", "This invitation is personal. Please don't share the link.")}</span>}
        </footer>
      </main>
    </div>
  );
}
