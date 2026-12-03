"use client";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang } from "@/components/i18n-client";

/** Seções da administração. Celular: chips roláveis; desktop: a barra de sempre (agora indicando a seção atual). */
export function AdminNav({ items }: { items: { href: string; pt: string; en: string; count?: number }[] }) {
  const { t } = useLang();
  const path = usePathname();
  return (
    <nav className="-mx-4 mb-5 md:mx-0 md:mb-6" aria-label={t("Administração", "Administration")}>
      <ul className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 md:flex-wrap md:gap-1 md:overflow-visible md:rounded-2xl md:bg-surface md:p-1.5">
        {items.map((x) => {
          const active = x.href === "/admin" ? path === "/admin" : path === x.href || path.startsWith(`${x.href}/`);
          return (
            <li key={x.href} className="shrink-0">
              <Link
                href={x.href}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold md:h-auto md:rounded-xl md:px-3.5 md:py-2",
                  active ? "bg-ink text-white md:bg-white md:text-ink md:shadow-sm" : "bg-surface text-ink-soft hover:text-ink md:bg-transparent md:hover:bg-white",
                )}
              >
                {t(x.pt, x.en)}
                {x.count ? <span className="rounded-full bg-pitanga px-1.5 text-xs text-white">{x.count}<span className="sr-only"> {t("pendentes", "pending")}</span></span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
