"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import { paletteOf, TEMPLATE_KEYS, TEMPLATES, templateOf, type TemplateKey } from "@/lib/site-templates";
import { useLang } from "../i18n-client";

/**
 * Escolha do modelo (por tipo de festa) e da paleta. Cada cartão mostra a tipografia e as cores do modelo
 * com o nome dos anfitriões, para a pessoa ver como fica antes de salvar.
 */
export function TemplatePicker({ template, theme, sample }: { template: string; theme: string; sample: string }) {
  const { t } = useLang();
  const [tk, setTk] = useState<TemplateKey>((TEMPLATE_KEYS.includes(template as TemplateKey) ? template : "classico") as TemplateKey);
  const tpl = templateOf(tk);
  const [pk, setPk] = useState(paletteOf(tpl, theme).key);
  const choose = (k: TemplateKey) => {
    setTk(k);
    setPk(paletteOf(templateOf(k), null).key);
  };

  return (
    <div className="space-y-5 sm:col-span-2">
      <fieldset>
        <legend className="text-sm font-semibold">{t("Modelo da página", "Page template")}</legend>
        <p className="text-xs text-ink-soft">{t("Cada tipo de festa tem letras, cores e abertura próprias. Você pode trocar quando quiser.", "Each party type has its own fonts, colors and opening. You can switch any time.")}</p>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {TEMPLATE_KEYS.map((k) => {
            const tp = templateOf(k);
            const pal = paletteOf(tp, null);
            return (
              <label key={k} className="cursor-pointer">
                <input type="radio" name="template" value={k} checked={tk === k} onChange={() => choose(k)} className="peer sr-only" />
                <span className="block overflow-hidden rounded-2xl border-2 border-line transition peer-checked:border-ink peer-focus-visible:ring-2 peer-focus-visible:ring-ink">
                  <span className="relative flex h-24 flex-col items-center justify-center px-2 text-center" style={{ background: pal.bg, color: pal.ink }}>
                    <span className="text-[11px]" style={{ color: pal.accent, fontFamily: tp.display }}>{t(tp.copy.eyebrow.pt, tp.copy.eyebrow.en)}</span>
                    <span className="mt-0.5 line-clamp-1 text-xl leading-tight" style={{ fontFamily: tp.script ?? tp.display, fontWeight: tp.script ? 400 : tp.displayWeight }}>{sample}</span>
                    <span className="mt-2 flex gap-1" aria-hidden>
                      {[pal.accent, pal.accent2, pal.ink].map((c) => <span key={c} className="size-3 rounded-full ring-1 ring-black/10" style={{ background: c }} />)}
                    </span>
                    {tk === k && <Check className="absolute right-2 top-2 size-4 rounded-full bg-ink p-0.5 text-white" aria-hidden />}
                  </span>
                  <span className="block px-3 py-2">
                    <span className="block text-sm font-semibold">{t(tp.pt, tp.en)}</span>
                    <span className="block text-xs leading-snug text-ink-soft">{t(tp.hint.pt, tp.hint.en)}</span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold">{t("Cores", "Colors")}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {Object.entries(TEMPLATES[tk].palettes).map(([k, pal]) => (
            <label key={k} className="cursor-pointer">
              <input type="radio" name="theme" value={k} checked={pk === k} onChange={() => setPk(k)} className="peer sr-only" />
              <span className="flex min-h-11 items-center gap-2 rounded-full border-2 border-line px-3 text-sm font-semibold peer-checked:border-ink peer-focus-visible:ring-2 peer-focus-visible:ring-ink">
                <span className="flex -space-x-1" aria-hidden>
                  {[pal.bg, pal.accent, pal.accent2].map((c) => <span key={c} className="size-5 rounded-full ring-2 ring-white" style={{ background: c }} />)}
                </span>
                {t(pal.pt, pal.en)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
