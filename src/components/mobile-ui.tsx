import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronRight } from "lucide-react";

/**
 * Barra de ação fixa no rodapé — só no celular, logo acima da barra de navegação.
 * Coloca a ação principal da tela ao alcance do polegar (ex.: "Solicitar orçamento").
 * Deixa um espaçador no fluxo da página para o conteúdo não ficar escondido atrás dela.
 */
export function MobileActionBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <>
      <div className="h-24 md:hidden" aria-hidden />
      <div className={clsx("fixed inset-x-0 bottom-[var(--tabbar-h)] z-30 border-t border-line bg-white/95 px-4 py-3 backdrop-blur md:hidden print:hidden", className)}>
        <div className="mx-auto flex max-w-md items-center gap-3">{children}</div>
      </div>
    </>
  );
}

/**
 * Abas de navegação por link. No celular rolam na horizontal (sem quebrar em duas linhas);
 * no desktop ficam como antes, sublinhadas.
 */
export function ScrollTabs({ items, label, className }: { items: { href: string; label: ReactNode; count?: number; active: boolean; alert?: boolean }[]; label: string; className?: string }) {
  return (
    <nav className={clsx("-mx-4 border-b border-line px-4 md:mx-0 md:px-0", className)} aria-label={label}>
      <ul className="no-scrollbar flex gap-1 overflow-x-auto">
        {items.map((x) => (
          <li key={x.href} className="shrink-0">
            <Link
              href={x.href}
              aria-current={x.active ? "page" : undefined}
              className={clsx(
                "-mb-px inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 text-sm font-semibold md:min-h-0 md:px-4 md:py-2.5",
                x.active ? "border-pitanga text-ink" : "border-transparent text-ink-soft hover:text-ink",
              )}
            >
              {x.label}
              {x.count != null && (
                <span className={clsx("rounded-full px-1.5 text-xs", x.alert && x.count > 0 ? "bg-pitanga text-white" : "bg-surface text-ink-soft")}>{x.count}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Atalho em forma de bloco (ícone + rótulo), para grades de ações rápidas no celular. */
export function QuickAction({ href, icon: I, label, hint, tone = "neutral" }: { href: string; icon: LucideIcon; label: string; hint?: string; tone?: "neutral" | "pitanga" | "ink" }) {
  return (
    <Link
      href={href}
      className={clsx(
        "flex min-h-20 flex-col justify-between gap-2 rounded-2xl p-3.5 transition-colors active:scale-[0.98]",
        tone === "pitanga" ? "bg-pitanga text-white" : tone === "ink" ? "bg-ink text-white" : "bg-surface text-ink hover:bg-line/60",
      )}
    >
      <I className="size-5" aria-hidden />
      <span>
        <span className="block text-sm font-bold leading-tight">{label}</span>
        {hint && <span className={clsx("block text-xs", tone === "neutral" ? "text-ink-soft" : "text-white/80")}>{hint}</span>}
      </span>
    </Link>
  );
}

/** Linha de pendência: "3 fornecedores aguardando aprovação →". Destaca o que precisa de ação agora. */
export function TodoRow({ href, icon: I, count, label, tone = "pitanga" }: { href: string; icon: LucideIcon; count: number; label: string; tone?: "pitanga" | "maracuja" | "ink" }) {
  return (
    <li>
      <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-surface">
        <span
          className={clsx(
            "grid size-10 shrink-0 place-items-center rounded-xl",
            count === 0 ? "bg-surface text-ink-soft" : tone === "pitanga" ? "bg-pitanga-soft text-pitanga" : tone === "maracuja" ? "bg-maracuja-soft text-[#7a5300]" : "bg-ink text-white",
          )}
        >
          <I className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 text-[0.95rem]">
          <strong className="font-display text-lg">{count}</strong> <span className={count === 0 ? "text-ink-soft" : ""}>{label}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
      </Link>
    </li>
  );
}

/** Link "voltar" com alvo de toque adequado. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-full px-1 text-sm font-semibold text-ink-soft hover:text-ink md:min-h-0">
      <span aria-hidden>←</span> {children}
    </Link>
  );
}
