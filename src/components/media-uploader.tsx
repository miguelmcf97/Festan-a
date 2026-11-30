"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { useLang } from "./i18n-client";

const MAX_SIDE = 1600;

/** Reduz a foto no navegador (≤ 1600 px, JPEG) antes do envio: upload rápido e banco enxuto. */
export async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

/** Envia um arquivo para /api/fornecedor/midia (fotos são reduzidas antes). Devolve a mensagem de erro, se houver. */
export async function uploadMedia(f: File, kind: "PHOTO" | "DOCUMENT"): Promise<string | null> {
  const body = new FormData();
  const blob = kind === "PHOTO" ? await shrink(f) : f;
  body.append("file", blob, blob === f ? f.name : f.name.replace(/\.\w+$/, "") + ".jpg");
  body.append("kind", kind);
  const res = await fetch("/api/fornecedor/midia", { method: "POST", body }).catch(() => null);
  if (res?.ok) return null;
  const data = res ? await res.json().catch(() => ({})) : {};
  return (data as { error?: string }).error ?? "upload";
}

export function MediaUploader({ kind, disabled, label, hint }: { kind: "PHOTO" | "DOCUMENT"; disabled?: boolean; label: string; hint?: string }) {
  const router = useRouter();
  const { t } = useLang();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const list = [...files];
    for (const [i, f] of list.entries()) {
      setBusy(list.length > 1 ? t(`Enviando ${i + 1} de ${list.length}…`, `Uploading ${i + 1} of ${list.length}…`) : t("Enviando…", "Uploading…"));
      const err = await uploadMedia(f, kind);
      if (err) {
        setError(err === "upload" ? t("Não foi possível enviar o arquivo. Tente de novo.", "Could not upload the file. Please try again.") : err);
        break;
      }
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div>
      <input
        ref={input}
        type="file"
        className="sr-only"
        id={`up-${kind}`}
        accept={kind === "PHOTO" ? "image/jpeg,image/png,image/webp" : "application/pdf,image/jpeg,image/png"}
        multiple={kind === "PHOTO"}
        disabled={disabled || Boolean(busy)}
        onChange={(e) => void onFiles(e.target.files)}
      />
      <label
        htmlFor={`up-${kind}`}
        className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-semibold hover:border-ink md:h-9 ${disabled || busy ? "pointer-events-none opacity-50" : ""}`}
      >
        <Upload className="size-4" aria-hidden /> {busy ?? label}
      </label>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
      {error && <p role="alert" className="mt-1 text-xs font-medium text-pitanga-dark">{error}</p>}
    </div>
  );
}
