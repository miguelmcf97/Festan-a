"use client";
import clsx from "clsx";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { X } from "lucide-react";
import { useLang } from "./i18n-client";

const OPEN_EVENT = "pf:sheet-open";
const MOBILE_QUERY = "(max-width: 767.98px)";
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Abre a folha com o `id` indicado (de qualquer lugar da página). */
export function openSheet(id: string) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
}

/** Botão que abre uma folha. Pode ficar longe dela na árvore (ex.: na barra de ação fixa). */
export function SheetTrigger({ target, children, ...props }: Omit<ComponentProps<"button">, "onClick" | "type"> & { target: string }) {
  return (
    <button type="button" aria-haspopup="dialog" aria-controls={target} onClick={() => openSheet(target)} {...props}>
      {children}
    </button>
  );
}

/**
 * Painel que vira "folha inferior" no celular.
 * - `responsive` (padrão): no desktop o conteúdo aparece normalmente na página; no celular fica
 *   escondido e abre como folha deslizando de baixo (filtros, formulário de orçamento…).
 *   É o MESMO DOM nos dois casos: nada de formulário duplicado nem ids repetidos.
 * - `mobile`: só existe como folha (ex.: menu "Mais" da barra inferior).
 * Acessível: role="dialog", foco preso dentro, Esc fecha, foco volta para quem abriu.
 */
export function ResponsiveSheet({
  id,
  title,
  children,
  className,
  mode = "responsive",
  closeOnSubmit = false,
}: {
  id: string;
  title: string;
  children: ReactNode;
  className?: string;
  mode?: "responsive" | "mobile";
  /** Fecha ao enviar um formulário de dentro (filtros GET). */
  closeOnSubmit?: boolean;
}) {
  const { t } = useLang();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    if (window.location.hash === `#${id}`) history.replaceState(null, "", window.location.pathname + window.location.search);
  }, [id]);

  // Abertura por evento (SheetTrigger) ou por âncora na URL (#orcamento depois do login, links de cards)
  useEffect(() => {
    const isMobile = () => window.matchMedia(MOBILE_QUERY).matches;
    const onOpen = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== id) return;
      if (mode === "responsive" && !isMobile()) {
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      opener.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    const onHash = () => {
      if (window.location.hash === `#${id}` && isMobile()) setOpen(true);
    };
    const mq = window.matchMedia(MOBILE_QUERY);
    const onResize = () => {
      if (!mq.matches && mode === "responsive") setOpen(false);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    window.addEventListener("hashchange", onHash);
    mq.addEventListener("change", onResize);
    onHash();
    // Navegação do Next (ex.: volta do login com #orcamento): a URL pode ser atualizada logo depois da montagem
    const raf = requestAnimationFrame(onHash);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener(OPEN_EVENT, onOpen);
      window.removeEventListener("hashchange", onHash);
      mq.removeEventListener("change", onResize);
    };
  }, [id, mode]);

  // Navegou para outra página: fecha (só quando o caminho muda de fato, não na montagem)
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    setOpen(false);
  }, [pathname]);

  // Folha aberta: trava a rolagem do fundo, prende o foco, Esc fecha
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab" || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const back = opener.current;
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
      back?.focus?.();
    };
  }, [open, close]);

  const sheetCls =
    "fixed inset-x-0 bottom-0 z-[70] max-h-[90dvh] overflow-y-auto overscroll-contain-y rounded-t-3xl bg-white px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl animate-sheet-in";
  const responsiveOpen =
    "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-[70] max-md:max-h-[90dvh] max-md:overflow-y-auto max-md:overscroll-contain-y max-md:rounded-t-3xl max-md:bg-white max-md:px-4 max-md:pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-md:shadow-2xl max-md:animate-sheet-in";

  return (
    <>
      {open && <div className={clsx("fixed inset-0 z-[65] bg-ink/45 animate-fade-in", mode === "responsive" && "md:hidden")} onClick={close} aria-hidden />}
      <div
        id={id}
        ref={ref}
        role={open ? "dialog" : undefined}
        aria-modal={open || undefined}
        aria-labelledby={open ? `${id}-title` : undefined}
        onSubmit={closeOnSubmit ? () => setOpen(false) : undefined}
        className={clsx(
          className,
          mode === "mobile" ? (open ? sheetCls : "hidden") : open ? responsiveOpen : "max-md:hidden",
        )}
      >
        {open && (
          <div className="sticky top-0 z-10 -mx-4 mb-3 bg-white px-4 pt-2 md:hidden">
            <div className="mx-auto h-1.5 w-10 rounded-full bg-line" aria-hidden />
            <div className="mt-2 flex items-center justify-between gap-3 pb-1">
              <h2 id={`${id}-title`} className="text-xl font-bold">{title}</h2>
              <button ref={closeBtn} type="button" onClick={close} className="grid size-11 place-items-center rounded-full bg-surface" aria-label={t("Fechar", "Close")}>
                <X className="size-5" aria-hidden />
              </button>
            </div>
          </div>
        )}
        {children}
      </div>
    </>
  );
}
