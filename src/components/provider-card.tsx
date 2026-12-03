"use client";
import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { Check, MapPin, TriangleAlert, Users } from "lucide-react";
import { formatRange } from "@/lib/format";
import { categoryName } from "@/lib/i18n";
import { useLang } from "./i18n-client";
import type { ProviderCard as Card } from "@/server/services/search";
import { DemoBadge, ProviderCover, Stars, VerifiedBadge } from "./ui";

/**
 * Card de fornecedor.
 * `rowOnMobile`: no celular vira uma linha compacta (foto à esquerda, card inteiro tocável),
 * mostrando mais resultados por tela; a ação principal fica no perfil, numa barra fixa.
 * Do `sm` para cima o card é o mesmo de sempre.
 */
export function ProviderCard({ p, action, compact = false, rowOnMobile = false }: { p: Card; action?: ReactNode; compact?: boolean; rowOnMobile?: boolean }) {
  const { lang, t } = useLang();
  const price = formatRange(p.priceMin, p.priceMax, lang);
  const row = rowOnMobile;
  return (
    <article className={clsx("relative flex w-full overflow-hidden rounded-2xl border border-line bg-white", row ? "flex-row sm:flex-col" : "flex-col")}>
      <Link href={`/fornecedores/${p.slug}`} className={clsx("block", row && "w-28 shrink-0 sm:w-auto")} tabIndex={-1} aria-hidden>
        {p.coverPhotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.coverPhotoUrl} alt="" loading="lazy" className={clsx("w-full object-cover", row ? "h-full min-h-32 sm:h-32 sm:min-h-0" : compact ? "h-24" : "h-32")} />
        ) : (
          <ProviderCover tone={p.coverTone} icon={p.categories[0]?.icon ?? "sparkles"} className={clsx(row ? "h-full min-h-32 sm:h-32 sm:min-h-0 max-sm:[&_span]:size-11 max-sm:[&_svg.lucide]:size-6" : compact ? "h-24" : "h-32")} />
        )}
      </Link>
      <div className={clsx("flex min-w-0 flex-1 flex-col", row ? "gap-1 p-3 sm:gap-2.5 sm:p-4" : "gap-2.5 p-4")}>
        <div className={clsx("flex flex-wrap items-center gap-1.5", row && "max-sm:order-last")}>
          <VerifiedBadge verified={p.verified} />
          {p.isDemo && <DemoBadge />}
        </div>
        <h3 className={clsx("font-bold leading-tight", row ? "text-base sm:text-lg" : "text-lg")}>
          {/* no modo linha (celular), o link do nome cobre o card inteiro */}
          <Link href={`/fornecedores/${p.slug}`} className={clsx("hover:underline", row && "max-sm:after:absolute max-sm:after:inset-0")}>{p.tradeName}</Link>
        </h3>
        {p.shortPitch && !compact && <p className={clsx("text-sm text-ink-soft", row && "hidden sm:block")}>{p.shortPitch}</p>}
        <p className="truncate text-xs text-ink-soft">{p.categories.map((c) => categoryName(c, lang)).join(", ")}</p>
        <div className={clsx("flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-soft", row ? "text-[0.8rem] sm:text-sm" : "text-sm")}>
          <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden />{p.location.name}{p.distanceKm != null && ` · ${p.distanceKm.toLocaleString(lang === "en" ? "en-US" : "pt-BR")} km`}</span>
          {p.maxGuests && <span className="inline-flex items-center gap-1"><Users className="size-4" aria-hidden />{t("até", "up to")} {p.maxGuests}</span>}
        </div>
        <Stars value={p.avgRating} count={p.reviewCount} />
        <p className="text-sm">
          {price ? <><strong>{price}</strong>{p.priceNote && <span className={clsx("text-ink-soft", row && "hidden sm:inline")}> · {p.priceNote}</span>}</> : <span className="text-ink-soft">{t("Preço sob consulta", "Price on request")}</span>}
        </p>
        {(p.reasons.length > 0 || p.warnings.length > 0) && (
          <ul className="space-y-1 text-[0.8rem]">
            {p.reasons.slice(0, compact ? 2 : 3).map((r) => (
              <li key={r} className={clsx("flex gap-1.5 text-folha", row && "hidden sm:flex")}><Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />{r}</li>
            ))}
            {p.warnings.slice(0, 2).map((w) => (
              <li key={w} className="flex gap-1.5 text-[#8a5a00]"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />{w}</li>
            ))}
          </ul>
        )}
        {action && <div className={clsx("mt-auto pt-2", row && "hidden sm:block")}>{action}</div>}
      </div>
    </article>
  );
}
