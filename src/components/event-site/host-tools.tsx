"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Check, Copy, ImagePlus, MessageCircle, Share2 } from "lucide-react";
import { shrink } from "../media-uploader";
import { useLang } from "../i18n-client";

/** Botões de envio do convite pessoal: copiar, compartilhar (celular) e WhatsApp. A Planfest não envia nada. */
export function InviteShare({ link, text, compact = false }: { link: string; text: string; compact?: boolean }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const full = `${text}\n${link}`;
  const btn = "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-sm font-semibold hover:border-ink md:min-h-9";
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={btn}
        onClick={async () => {
          await navigator.clipboard?.writeText(full).catch(() => {});
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        }}
      >
        {copied ? <Check className="size-4 text-folha" aria-hidden /> : <Copy className="size-4" aria-hidden />}
        {copied ? t("Copiado", "Copied") : compact ? t("Copiar", "Copy") : t("Copiar convite", "Copy invitation")}
      </button>
      <a className={btn} href={`https://wa.me/?text=${encodeURIComponent(full)}`} target="_blank" rel="noopener noreferrer">
        <MessageCircle className="size-4" aria-hidden /> WhatsApp
      </a>
      <button
        type="button"
        className={`${btn} md:hidden`}
        onClick={() => navigator.share?.({ text, url: link }).catch(() => {})}
      >
        <Share2 className="size-4" aria-hidden /> {t("Compartilhar", "Share")}
      </button>
    </div>
  );
}

/**
 * Envio de fotos da página, sempre aberto: área grande de toque/arrastar (celular abre a galeria ou a câmera).
 * As fotos são reduzidas no aparelho antes do envio. `remaining` = quantas ainda cabem.
 */
export function SitePhotoUploader({ siteId, remaining }: { siteId: string; remaining: number }) {
  const { t } = useLang();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const full = remaining <= 0;

  async function onFiles(files: FileList | File[] | null) {
    const list = [...(files ?? [])].filter((f) => f.type.startsWith("image/"));
    if (!list.length) return;
    setError(null);
    if (list.length > remaining) setError(t(`Cabem só mais ${remaining} ${remaining === 1 ? "foto" : "fotos"}; enviamos as primeiras.`, `Only ${remaining} more photo${remaining === 1 ? "" : "s"} fit; we sent the first ones.`));
    const batch = list.slice(0, Math.max(0, remaining));
    for (const [i, f] of batch.entries()) {
      setBusy(batch.length > 1 ? t(`Enviando ${i + 1} de ${batch.length}…`, `Uploading ${i + 1} of ${batch.length}…`) : t("Enviando…", "Uploading…"));
      const blob = await shrink(f);
      const body = new FormData();
      body.append("siteId", siteId);
      body.append("file", blob, f.name.replace(/\.\w+$/, "") + ".jpg");
      const res = await fetch("/api/paginas/midia", { method: "POST", body }).catch(() => null);
      if (!res?.ok) {
        const data = res ? await res.json().catch(() => ({})) : {};
        setError((data as { error?: string }).error ?? t("Não foi possível enviar a foto. Tente de novo.", "Could not upload the photo. Try again."));
        break;
      }
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div>
      <input ref={input} id={`site-photos-${siteId}`} data-testid="site-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={full || Boolean(busy)} onChange={(e) => void onFiles(e.target.files)} />
      <label
        htmlFor={`site-photos-${siteId}`}
        onDragOver={(e) => { e.preventDefault(); if (!full) setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!full && !busy) void onFiles(e.dataTransfer.files); }}
        className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed px-4 py-5 text-center transition ${over ? "border-pitanga bg-pitanga-soft" : "border-line bg-surface hover:border-ink"} ${full || busy ? "pointer-events-none opacity-60" : ""}`}
      >
        <ImagePlus className="size-7 text-pitanga" aria-hidden />
        <span className="font-semibold">{busy ?? (full ? t("Limite de fotos atingido", "Photo limit reached") : t("Adicionar fotos", "Add photos"))}</span>
        {!busy && !full && <span className="text-xs text-ink-soft">{t(`Toque para escolher ou arraste aqui · JPG, PNG ou WebP · cabem mais ${remaining}`, `Tap to choose or drag here · JPG, PNG or WebP · ${remaining} more fit`)}</span>}
      </label>
      {error && <p role="alert" className="mt-1 text-xs font-medium text-pitanga-dark">{error}</p>}
    </div>
  );
}
