import "./fonts";
import type { CSSProperties } from "react";
import { CalendarPlus, Clock, MapPin, Navigation, Shirt } from "lucide-react";
import type { GuestResult } from "@/app/convite/[token]/actions";
import { formatDate } from "@/lib/format";
import type { Lang, T } from "@/lib/i18n";
import { paletteOf, templateOf, type SiteTemplate } from "@/lib/site-templates";
import { embedUrl, type VideoRef } from "@/lib/video";
import { GiftPix } from "./gift-pix";
import { Divider, HeroDecor, Wave } from "./ornaments";
import { RsvpForm, type RsvpGuest } from "./rsvp-form";

export type SiteForView = {
  id: string; title: string; hosts: string | null; story: string | null; date: string | null; time: string | null; venueName: string | null; venueAddress: string | null;
  dressCode: string | null; template: string; theme: string; schedule: string | null; videos: VideoRef[]; maxCompanions: number; rsvpDeadline: string | null;
  giftsEnabled: boolean; giftsIntro: string | null; pixKey: string | null; pixName: string | null; pixCity: string | null;
};

/** "Sábado, 22 de maio de 2027" (só a primeira letra maiúscula). */
const longDate = (d: string, lang: Lang) => {
  const s = new Date(`${d}T12:00:00`).toLocaleDateString(lang === "en" ? "en-US" : "pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const dayParts = (d: string, lang: Lang) => {
  const dt = new Date(`${d}T12:00:00`);
  const loc = lang === "en" ? "en-US" : "pt-BR";
  return { day: dt.getUTCDate(), month: dt.toLocaleDateString(loc, { month: "long", timeZone: "UTC" }), weekday: dt.toLocaleDateString(loc, { weekday: "long", timeZone: "UTC" }), year: dt.getUTCFullYear() };
};
const daysUntil = (d: string, today: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

/** "16:00 Cerimônia" → { time, text }. */
function scheduleItems(s: string | null) {
  return (s ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 20)
    .map((l) => {
      const m = l.match(/^(\d{1,2}(?:[:h]\d{2})?h?)\s*[-–—·]?\s*(.*)$/i);
      return m && m[2] ? { time: m[1].replace(/h$/i, "h"), text: m[2] } : { time: null, text: l };
    });
}

function calendarLink(site: SiteForView) {
  if (!site.date) return null;
  const d = site.date.replace(/-/g, "");
  const tm = site.time?.replace(":", "") ?? null;
  const start = tm ? `${d}T${tm}00` : d;
  const endDate = new Date(Date.parse(`${site.date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10).replace(/-/g, "");
  const end = tm ? `${d}T${String(Math.min(23, Number(tm.slice(0, 2)) + 4)).padStart(2, "0")}${tm.slice(2)}00` : endDate;
  const q = new URLSearchParams({ action: "TEMPLATE", text: site.title, dates: `${start}/${end}`, location: [site.venueName, site.venueAddress].filter(Boolean).join(", "), ctz: "America/Sao_Paulo" });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/**
 * A página do evento como o convidado vê. Usada no convite (/convite/{token}) e na prévia do anfitrião.
 * O modelo (casamento, infantil, 15 anos…) decide fontes, cores, abertura e textos; o conteúdo é do anfitrião.
 */
export function SiteView({
  site, gifts, photos, guest, mode, token, rsvpOpen, today, rsvpAction, personalLink, lang, t,
}: {
  site: SiteForView;
  gifts: { id: string; name: string; description: string | null; amount: number | null }[];
  photos: string[];
  guest: RsvpGuest | null;
  mode: "site" | "guest" | "preview";
  token: string | null;
  rsvpOpen: boolean;
  today: string;
  rsvpAction?: (p: GuestResult, fd: FormData) => Promise<GuestResult>;
  personalLink?: string | null;
  lang: Lang;
  t: T;
}) {
  const tpl = templateOf(site.template);
  const pal = paletteOf(tpl, site.theme);
  const c = (k: keyof SiteTemplate["copy"]) => t(tpl.copy[k].pt, tpl.copy[k].en);
  const [cover, ...gallery] = photos;
  const mapQuery = encodeURIComponent([site.venueName, site.venueAddress].filter(Boolean).join(", "));
  const showGifts = site.giftsEnabled && Boolean(site.pixKey);
  const items = scheduleItems(site.schedule);
  const cal = calendarLink(site);
  const left = site.date ? daysUntil(site.date, today) : null;
  const vars = {
    "--pg-bg": pal.bg, "--pg-surface": pal.surface, "--pg-ink": pal.ink, "--pg-muted": pal.muted, "--pg-accent": pal.accent, "--pg-accent2": pal.accent2,
    "--pg-on-accent": pal.onAccent, "--pg-radius": tpl.radius, "--pg-display": tpl.display, "--pg-body": tpl.body, "--pg-script": tpl.script ?? tpl.display,
    background: pal.bg, color: pal.ink, fontFamily: tpl.body,
  } as CSSProperties;
  const display = { fontFamily: tpl.display, fontWeight: tpl.displayWeight } as CSSProperties;
  const nav = [
    { id: "evento", label: t("Quando e onde", "When and where") },
    site.story ? { id: "historia", label: c("story") } : null,
    items.length ? { id: "programacao", label: c("schedule") } : null,
    gallery.length ? { id: "fotos", label: c("photos") } : null,
    site.videos.length ? { id: "videos", label: c("videos") } : null,
    { id: "presenca", label: t("Presença", "RSVP") },
    showGifts ? { id: "presentes", label: c("gifts") } : null,
  ].filter(Boolean) as { id: string; label: string }[];
  const heading = (id: string, text: string) => (
    <div className="mb-6 text-center">
      <h2 id={id} className="text-[2rem] leading-tight sm:text-[2.6rem]" style={display}>{text}</h2>
      <Divider ornament={tpl.ornament} className="mt-3 text-[var(--pg-muted)]" />
    </div>
  );
  const card = "bg-[var(--pg-surface)] rounded-[var(--pg-radius)] shadow-[0_1px_2px_rgba(0,0,0,.04),0_8px_24px_-12px_rgba(0,0,0,.18)]";
  const btn = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-7 font-semibold transition hover:opacity-90";
  const titleLine = tpl.script && site.hosts ? site.hosts : site.title;
  const subLine = tpl.script && site.hosts ? site.title : site.hosts;

  return (
    <div style={vars} className="min-h-dvh pb-[env(safe-area-inset-bottom)]">
      {/* ── Abertura ── */}
      {tpl.hero === "fullbleed" && (
        <header className="relative isolate flex min-h-[86svh] items-center justify-center overflow-hidden px-6 py-20 text-center">
          {cover ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cover} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
              <div className="absolute inset-0 -z-10 bg-black/45" aria-hidden />
            </>
          ) : (
            <div className="absolute inset-0 -z-10" style={{ background: pal.accent2 }} aria-hidden><HeroDecor ornament={tpl.ornament} /></div>
          )}
          <div className={`max-w-3xl ${cover ? "text-white" : ""}`}>
            <p className="text-sm italic tracking-[0.18em] opacity-90 sm:text-base" style={{ fontFamily: tpl.display }}>{c("eyebrow")}</p>
            {tpl.script ? (
              <h1 className="mt-4 text-[3.6rem] leading-[1.05] sm:text-[6rem]" style={{ fontFamily: tpl.script }}>{titleLine}</h1>
            ) : (
              <h1 className="mt-4 text-[2.6rem] leading-[1.05] sm:text-[4.5rem]" style={display}>{titleLine}</h1>
            )}
            {subLine && <p className="mt-3 text-xl sm:text-2xl" style={{ fontFamily: tpl.display }}>{subLine}</p>}
            <Divider ornament={tpl.ornament} className={`my-6 ${cover ? "text-white" : "text-[var(--pg-muted)]"}`} />
            {site.date && <p className="text-lg sm:text-2xl" style={{ fontFamily: tpl.display }}>{longDate(site.date, lang)}{site.time ? ` · ${site.time}` : ""}</p>}
            {site.venueName && <p className="mt-1 opacity-90">{site.venueName}</p>}
            <a href="#presenca" className={`${btn} mt-8`} style={{ background: pal.accent, color: pal.onAccent }}>{t("Confirmar presença", "RSVP")}</a>
          </div>
        </header>
      )}

      {tpl.hero === "playful" && (
        <header className="relative isolate overflow-hidden pb-16 pt-10 sm:pt-16">
          <HeroDecor ornament={tpl.ornament} />
          <div className="relative mx-auto grid max-w-5xl items-center gap-10 px-5 md:grid-cols-[1.15fr_1fr]">
            <div className="text-center md:text-left">
              <span className="inline-block -rotate-2 rounded-full px-4 py-1.5 text-sm font-semibold" style={{ background: pal.accent2, color: pal.ink }}>{c("eyebrow")}</span>
              <h1 className="mt-4 text-[2.8rem] leading-[1.02] sm:text-[4.2rem]" style={{ ...display, color: pal.accent }}>{site.title}</h1>
              {site.hosts && <p className="mt-3 text-lg">{site.hosts}</p>}
              <ul className="mt-5 flex flex-wrap justify-center gap-2 text-sm font-semibold md:justify-start">
                {site.date && <li className={`${card} px-4 py-2`}>{longDate(site.date, lang)}</li>}
                {site.time && <li className={`${card} px-4 py-2`}>{site.time}</li>}
                {site.venueName && <li className={`${card} px-4 py-2`}>{site.venueName}</li>}
              </ul>
              <a href="#presenca" className={`${btn} mt-7 text-lg`} style={{ background: pal.accent, color: pal.onAccent }}>{t("Confirmar presença", "RSVP")}</a>
            </div>
            <div className="mx-auto w-64 sm:w-80">
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover} alt="" className="aspect-square w-full rotate-2 rounded-[40%_60%_55%_45%/50%_45%_55%_50%] border-8 border-white object-cover shadow-xl" />
              ) : (
                <svg viewBox="0 0 200 240" className="w-full" aria-hidden>
                  <ellipse cx="72" cy="80" rx="50" ry="60" fill={pal.accent} />
                  <ellipse cx="136" cy="96" rx="44" ry="54" fill={pal.accent2} />
                  <path d="M72 140c0 30-14 50-6 96M136 150c0 26 10 46 2 86" stroke={pal.ink} strokeOpacity=".4" strokeWidth="2" fill="none" />
                  <ellipse cx="56" cy="60" rx="10" ry="16" fill="#fff" opacity=".35" />
                </svg>
              )}
            </div>
          </div>
          <Wave color={pal.surface} />
        </header>
      )}

      {tpl.hero === "split" && (
        <header className="grid min-h-[78svh] md:grid-cols-[1.1fr_1fr]">
          <div className="relative flex flex-col justify-center px-6 py-14 sm:px-12" style={{ background: pal.accent, color: pal.onAccent }}>
            <p className="text-lg font-semibold opacity-90">{c("eyebrow")}</p>
            <h1 className="mt-3 text-[3rem] leading-[0.95] sm:text-[5.2rem]" style={display}>{site.title}</h1>
            {site.hosts && <p className="mt-4 text-lg opacity-90">{site.hosts}</p>}
            {site.date && (
              <p className="mt-8 flex items-end gap-3" style={display}>
                <span className="text-[4.5rem] leading-none sm:text-[6rem]">{dayParts(site.date, lang).day}</span>
                <span className="pb-2 text-xl capitalize leading-tight">{dayParts(site.date, lang).month}<br /><span className="text-base opacity-80">{dayParts(site.date, lang).weekday}{site.time ? ` · ${site.time}` : ""}</span></span>
              </p>
            )}
            <a href="#presenca" className={`${btn} mt-8 self-start`} style={{ background: pal.onAccent, color: pal.accent }}>{t("Confirmar presença", "RSVP")}</a>
          </div>
          <div className="relative min-h-[46svh]" style={{ background: pal.accent2 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {cover && <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />}
          </div>
        </header>
      )}

      {tpl.hero === "framed" && (
        <header className="relative">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="h-[44vh] max-h-[480px] min-h-56 w-full object-cover" />
          ) : (
            <div className="h-40 w-full sm:h-56" style={{ background: pal.accent }} aria-hidden />
          )}
          <div className="relative z-10 mx-auto -mt-20 max-w-2xl px-4">
            <div className={`${card} p-7 text-center sm:p-10`}>
              <p className="text-sm font-semibold" style={{ color: pal.accent }}>{c("eyebrow")}</p>
              <h1 className="mt-2 text-[2.2rem] leading-tight sm:text-5xl" style={display}>{site.title}</h1>
              {site.hosts && <p className="mt-2 text-lg text-[var(--pg-muted)]">{site.hosts}</p>}
              {site.date && <p className="mt-4 font-semibold">{longDate(site.date, lang)}{site.time ? ` · ${site.time}` : ""}</p>}
              <a href="#presenca" className={`${btn} mt-6`} style={{ background: pal.accent, color: pal.onAccent }}>{t("Confirmar presença", "RSVP")}</a>
            </div>
          </div>
        </header>
      )}

      {/* ── Navegação entre seções ── */}
      <nav aria-label={t("Seções do convite", "Invitation sections")} className="sticky top-[var(--pg-top,0px)] z-20 border-b border-black/5 backdrop-blur" style={{ background: `${pal.bg}E6` }}>
        <ul className="no-scrollbar mx-auto flex max-w-3xl gap-1 overflow-x-auto px-3 py-2 text-sm font-semibold">
          {nav.map((n) => (
            <li key={n.id} className="shrink-0"><a href={`#${n.id}`} className="inline-flex min-h-10 items-center rounded-full px-3 hover:bg-black/5">{n.label}</a></li>
          ))}
        </ul>
      </nav>

      <main className="mx-auto max-w-3xl space-y-20 px-5 py-14 sm:py-20">
        {/* ── Quando e onde ── */}
        <section aria-labelledby="evento" className="scroll-mt-16">
          {heading("evento", t("Quando e onde", "When and where"))}
          <div className="grid gap-4 sm:grid-cols-2">
            {site.date && (
              <div className={`${card} p-6 text-center`}>
                <p className="text-sm capitalize text-[var(--pg-muted)]">{dayParts(site.date, lang).weekday}</p>
                <p className="text-6xl leading-none" style={{ ...display, color: pal.accent }}>{dayParts(site.date, lang).day}</p>
                <p className="mt-1 text-lg capitalize" style={{ fontFamily: tpl.display }}>{dayParts(site.date, lang).month} {dayParts(site.date, lang).year}</p>
                {site.time && <p className="mt-2 inline-flex items-center gap-1.5 font-semibold"><Clock className="size-4" aria-hidden />{site.time}</p>}
                {left != null && (
                  <p className="mt-3 text-sm font-semibold" style={{ color: pal.accent }}>
                    {left > 1 ? t(`Faltam ${left} dias`, `${left} days to go`) : left === 1 ? t("É amanhã!", "It's tomorrow!") : left === 0 ? t("É hoje!", "It's today!") : t("Já aconteceu. Obrigado a todos!", "It already happened. Thank you all!")}
                  </p>
                )}
                {cal && left != null && left >= 0 && (
                  <a href={cal} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-4"><CalendarPlus className="size-4" aria-hidden />{t("Adicionar à agenda", "Add to calendar")}</a>
                )}
              </div>
            )}
            {(site.venueName || site.venueAddress) && (
              <div className={`${card} flex flex-col p-6 text-center`}>
                <MapPin className="mx-auto size-6" style={{ color: pal.accent }} aria-hidden />
                <p className="mt-2 text-sm text-[var(--pg-muted)]">{c("venue")}</p>
                {site.venueName && <p className="text-xl" style={display}>{site.venueName}</p>}
                {site.venueAddress && <p className="mt-1 text-[var(--pg-muted)]">{site.venueAddress}</p>}
                <div className="mt-auto flex flex-wrap justify-center gap-x-4 pt-3">
                  <a href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-4"><MapPin className="size-4" aria-hidden />{t("Ver no mapa", "See on the map")}</a>
                  <a href={`https://www.google.com/maps/dir/?api=1&destination=${mapQuery}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold underline underline-offset-4"><Navigation className="size-4" aria-hidden />{t("Como chegar", "Directions")}</a>
                </div>
              </div>
            )}
          </div>
          {site.dressCode && <p className="mt-4 flex items-center justify-center gap-2 text-center"><Shirt className="size-5" style={{ color: pal.accent }} aria-hidden />{t("Traje:", "Dress code:")} <strong>{site.dressCode}</strong></p>}
        </section>

        {site.story && (
          <section aria-labelledby="historia" className="scroll-mt-16">
            {heading("historia", c("story"))}
            <p className={`whitespace-pre-line text-center text-[1.1rem] leading-relaxed ${tpl.script ? "text-[1.25rem]" : ""}`} style={tpl.script ? { fontFamily: tpl.display } : undefined}>{site.story}</p>
          </section>
        )}

        {items.length > 0 && (
          <section aria-labelledby="programacao" className="scroll-mt-16">
            {heading("programacao", c("schedule"))}
            <ol className="relative mx-auto max-w-md space-y-5 border-l-2 pl-6" style={{ borderColor: pal.accent2 }}>
              {items.map((it, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[33px] top-1 size-4 rounded-full border-4" style={{ background: pal.accent, borderColor: pal.bg }} aria-hidden />
                  {it.time && <p className="text-sm font-bold" style={{ color: pal.accent }}>{it.time}</p>}
                  <p className="text-lg" style={{ fontFamily: tpl.display }}>{it.text}</p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {gallery.length > 0 && (
          <section aria-labelledby="fotos" className="scroll-mt-16">
            {heading("fotos", c("photos"))}
            <ul className="columns-2 gap-3 sm:columns-3">
              {gallery.map((src, i) => (
                <li key={src} className="mb-3 break-inside-avoid">
                  <a href={src} target="_blank" rel="noopener" className="block overflow-hidden rounded-[var(--pg-radius)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={t(`Foto ${i + 2}`, `Photo ${i + 2}`)} loading="lazy" className="w-full transition duration-300 hover:scale-[1.03]" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {site.videos.length > 0 && (
          <section aria-labelledby="videos" className="scroll-mt-16">
            {heading("videos", c("videos"))}
            <ul className="space-y-5">
              {site.videos.map((v, i) => (
                <li key={`${v.provider}-${v.id}`} className={`${card} overflow-hidden`}>
                  <iframe
                    src={embedUrl(v)}
                    title={t(`Vídeo ${i + 1} de ${site.title}`, `Video ${i + 1} of ${site.title}`)}
                    className="aspect-video w-full"
                    loading="lazy"
                    allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="presenca" className="scroll-mt-16">
          {heading("presenca", c("rsvp"))}
          <div className={`${card} p-6 sm:p-8`}>
            <p className="mb-5 text-center text-[var(--pg-muted)]">{c("rsvpIntro")}</p>
            {mode === "preview" || !rsvpAction || !token ? (
              <p className="rounded-2xl bg-black/5 p-4 text-center text-sm">{t("Prévia: aqui o convidado informa o nome, se vai, os acompanhantes e uma mensagem. Você aprova cada presença no painel.", "Preview: here the guest enters their name, whether they're coming, plus-ones and a message. You approve each RSVP in your dashboard.")}</p>
            ) : (
              <RsvpForm
                action={rsvpAction}
                token={token}
                siteId={site.id}
                guest={guest}
                maxCompanions={guest && !guest.viaLink ? guest.maxCompanions : site.maxCompanions}
                open={rsvpOpen}
                accent={pal.accent}
                onAccent={pal.onAccent}
                deadlineLabel={site.rsvpDeadline ? formatDate(site.rsvpDeadline, lang) : null}
                personalLink={personalLink ?? null}
              />
            )}
          </div>
        </section>

        {showGifts && (
          <section aria-labelledby="presentes" className="scroll-mt-16">
            {heading("presentes", c("gifts"))}
            <p className="mx-auto mb-6 max-w-xl whitespace-pre-line text-center text-[var(--pg-muted)]">{site.giftsIntro ?? c("giftsIntro")}</p>
            <GiftPix gifts={gifts} pix={{ key: site.pixKey!, name: site.pixName ?? "", city: site.pixCity ?? "" }} token={token} siteId={site.id} guestName={guest?.name} accent={pal.accent} onAccent={pal.onAccent} radius={tpl.radius} display={tpl.display} preview={mode === "preview"} />
          </section>
        )}

        <footer className="pt-4 text-center">
          <p className="text-lg" style={{ fontFamily: tpl.display }}>{c("closing")}</p>
          {(site.hosts || site.title) && <p className="mt-1 text-3xl sm:text-4xl" style={tpl.script ? { fontFamily: tpl.script } : display}>{site.hosts ?? site.title}</p>}
          <p className="mt-10 text-xs text-[var(--pg-muted)]">
            {t("Página criada na", "Page made with")} <a href="/" className="font-semibold underline">Planfest</a>
            {mode === "guest" && <span className="block">{t("Este é o seu link pessoal. Por favor, não compartilhe.", "This is your personal link. Please don't share it.")}</span>}
          </p>
        </footer>
      </main>
    </div>
  );
}
