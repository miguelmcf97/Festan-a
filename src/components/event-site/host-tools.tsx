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

/** Envio de fotos da página (reduzidas no navegador antes do envio). */
export function SitePhotoUploader({ siteId, disabled }: { siteId: string; disabled?: boolean }) {
  const { t } = useLang();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = [...files];
    for (const [i, f] of list.entries()) {
      setBusy(list.length > 1 ? t(`Enviando ${i + 1} de ${list.length}…`, `Uploading ${i + 1} of ${list.length}…`) : t("Enviando…", "Uploading…"));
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
      <input ref={input} id="site-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={disabled || Boolean(busy)} onChange={(e) => void onFiles(e.target.files)} />
      <label htmlFor="site-photos" className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-semibold hover:border-ink ${disabled || busy ? "pointer-events-none opacity-50" : ""}`}>
        <ImagePlus className="size-4" aria-hidden /> {busy ?? t("Adicionar fotos", "Add photos")}
      </label>
      {error && <p role="alert" className="mt-1 text-xs font-medium text-pitanga-dark">{error}</p>}
    </div>
  );
}
