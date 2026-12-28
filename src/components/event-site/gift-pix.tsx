"use client";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, FileCheck2, Gift, Paperclip, X } from "lucide-react";
import { pixPayload } from "@/lib/pix";
import { msg } from "@/lib/messages-en";
import { shrink } from "../media-uploader";
import { useLang } from "../i18n-client";

type GiftItem = { id: string; name: string; description: string | null; amount: number | null };
type Pix = { key: string; name: string; city: string };

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Lista de presentes em dinheiro. O convidado escolhe, paga com o Pix do anfitrião (QR ou copia e cola) e
 * anexa o COMPROVANTE (print ou PDF): assim o anfitrião identifica o presente sem abrir o extrato.
 * Ninguém além dos anfitriões vê quem presenteou, o valor ou o comprovante.
 */
export function GiftPix({ gifts, pix, token, siteId, guestName, accent, onAccent, radius, display, preview }: { gifts: GiftItem[]; pix: Pix | null; token: string | null; siteId: string; guestName?: string; accent: string; onAccent: string; radius: string; display: string; preview?: boolean }) {
  const { t } = useLang();
  const [open, setOpen] = useState<GiftItem | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  const free: GiftItem = { id: "", name: t("Valor livre", "Any amount"), description: t("Você escolhe quanto quer dar.", "You choose how much to give."), amount: null };

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2">
        {[...gifts, free].map((g) => (
          <li key={g.id || "livre"} className="flex flex-col bg-[var(--pg-surface)] p-5 shadow-[0_1px_2px_rgba(0,0,0,.04),0_8px_24px_-12px_rgba(0,0,0,.18)]" style={{ borderRadius: radius }}>
            <span className="grid size-11 place-items-center rounded-full" style={{ background: `${accent}1F`, color: accent }}><Gift className="size-5" aria-hidden /></span>
            <p className="mt-3 text-xl leading-tight" style={{ fontFamily: display }}>{g.name}</p>
            {g.description && <p className="mt-1 text-sm text-[var(--pg-muted)]">{g.description}</p>}
            <p className="mt-3 text-lg font-semibold">{g.amount ? brl(g.amount) : t("Valor a sua escolha", "Your choice")}</p>
            <button type="button" disabled={!pix} onClick={() => setOpen(g)} className="mt-4 inline-flex h-11 items-center justify-center gap-2 self-start rounded-full px-5 text-sm font-semibold disabled:opacity-50" style={{ background: accent, color: onAccent }}>
              {t("Presentear", "Give this gift")}
            </button>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} onClose={() => setOpen(null)} aria-labelledby="gift-title" className="m-0 mt-auto w-full max-w-none rounded-t-3xl bg-white p-0 text-[#2A1846] backdrop:bg-black/50 sm:m-auto sm:max-w-md sm:rounded-3xl">
        {open && pix && <GiftDialog gift={open} pix={pix} token={token} siteId={siteId} guestName={guestName} accent={accent} onAccent={onAccent} preview={preview} onClose={() => setOpen(null)} />}
      </dialog>
    </>
  );
}

function GiftDialog({ gift, pix, token, siteId, guestName, accent, onAccent, preview, onClose }: { gift: GiftItem; pix: Pix; token: string | null; siteId: string; guestName?: string; accent: string; onAccent: string; preview?: boolean; onClose: () => void }) {
  const { lang, t } = useLang();
  const [value, setValue] = useState(gift.amount ? String(gift.amount / 100) : "");
  const cents = Math.round(Number(value.replace(/\./g, "").replace(",", ".")) * 100) || 0;
  const code = cents >= 100 ? pixPayload({ key: pix.key, name: pix.name, city: pix.city, amountCents: cents }) : null;
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok?: string; error?: string } | null>(null);
  useEffect(() => {
    if (!code) return setQr(null);
    QRCode.toDataURL(code, { margin: 1, width: 240 }).then(setQr).catch(() => setQr(null));
  }, [code]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file) return setResult({ error: "Anexe o comprovante do Pix (foto ou PDF)." });
    setBusy(true);
    setResult(null);
    const fd = new FormData(e.currentTarget);
    fd.set("amount", (cents / 100).toFixed(2).replace(".", ","));
    // imagens são reduzidas no aparelho antes do envio; PDF vai como está
    const upload = file.type === "application/pdf" ? file : await shrink(file).catch(() => file);
    fd.set("file", upload, file.type === "application/pdf" ? file.name : "comprovante.jpg");
    const res = await fetch("/api/convite/presente", { method: "POST", body: fd }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    setResult(res?.ok ? { ok: (data as { ok?: string }).ok } : { error: (data as { error?: string }).error ?? "Não foi possível enviar agora. Tente de novo." });
  }

  return (
    <div className="max-h-[90dvh] overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
      <div className="flex items-start justify-between gap-3">
        <h2 id="gift-title" className="font-display text-xl font-bold">{gift.name}</h2>
        <button type="button" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/5" aria-label={t("Fechar", "Close")}><X className="size-5" /></button>
      </div>
      {result?.ok ? (
        <div className="mt-4 space-y-4">
          <p role="status" className="rounded-2xl bg-[#EAF7F1] p-4 font-semibold text-[#0F8A68]">{msg(result.ok, lang)}</p>
          <button type="button" onClick={onClose} className="h-12 w-full rounded-full font-semibold" style={{ background: accent, color: onAccent }}>{t("Fechar", "Close")}</button>
        </div>
      ) : (
        <>
          {gift.amount == null ? (
            <label className="mt-3 block text-sm font-semibold">
              {t("Valor do presente (R$)", "Gift amount (R$)")}
              <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="100,00" className="mt-1 block h-12 w-full rounded-xl border border-black/15 px-3 text-base" />
            </label>
          ) : (
            <p className="mt-1 text-lg font-semibold">{brl(gift.amount)}</p>
          )}
          <ol className="mt-4 space-y-5 text-sm">
            <li>
              <p className="font-semibold">1. {t("Faça o Pix no app do seu banco", "Send the Pix in your bank app")}</p>
              {code ? (
                <div className="mt-2 flex flex-col items-center gap-3 rounded-2xl bg-[#FBF7F2] p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {qr && <img src={qr} alt={t("QR Code do Pix", "Pix QR code")} className="size-48 rounded-lg bg-white p-1" />}
                  <button
                    type="button"
                    onClick={async () => { await navigator.clipboard?.writeText(code).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2500); }}
                    className="inline-flex h-11 items-center gap-2 rounded-full border border-black/15 bg-white px-4 font-semibold"
                  >
                    {copied ? <Check className="size-4 text-[#0F8A68]" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                    {copied ? t("Código copiado", "Code copied") : t("Copiar código Pix", "Copy Pix code")}
                  </button>
                  <p className="text-center text-xs text-[#6B5B85]">{t(`O Pix vai direto para ${pix.name}. A Planfest não recebe nem cobra nada sobre o presente.`, `The Pix goes straight to ${pix.name}. Planfest neither receives nor charges anything on the gift.`)}</p>
                </div>
              ) : (
                <p className="mt-1 text-[#6B5B85]">{t("Digite o valor para gerar o QR Code.", "Enter the amount to generate the QR code.")}</p>
              )}
            </li>
            <li>
              <p className="font-semibold">2. {t("Anexe o comprovante", "Attach the receipt")}</p>
              <p className="text-[#6B5B85]">{t("Um print da tela do banco ou o PDF. Só os anfitriões veem.", "A screenshot from your bank or the PDF. Only the hosts see it.")}</p>
              {preview || !token ? (
                <p className="mt-2 rounded-xl bg-[#FFF7E0] p-3 text-[#6b4800]">{t("Prévia: aqui o convidado anexa o comprovante e envia.", "Preview: here the guest attaches the receipt and sends it.")}</p>
              ) : (
                <form onSubmit={submit} className="mt-3 space-y-3">
                  <input type="hidden" name="token" value={token} />
                  <input type="hidden" name="siteId" value={siteId} />
                  <input type="hidden" name="giftId" value={gift.id} />
                  <input id="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                  <label htmlFor="receipt" className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 border-dashed px-3 font-semibold ${file ? "border-[#0F8A68] text-[#0F8A68]" : "border-black/20"}`}>
                    {file ? <FileCheck2 className="size-5 shrink-0" aria-hidden /> : <Paperclip className="size-5 shrink-0" aria-hidden />}
                    <span className="truncate">{file ? file.name : t("Escolher comprovante", "Choose receipt")}</span>
                  </label>
                  <label className="block font-semibold">
                    {t("Seu nome", "Your name")}
                    <input name="guestName" defaultValue={guestName} required maxLength={80} className="mt-1 block h-12 w-full rounded-xl border border-black/15 px-3 text-base font-normal" />
                  </label>
                  <label className="block font-semibold">
                    {t("Recado (opcional)", "Note (optional)")}
                    <textarea name="message" rows={2} maxLength={400} className="mt-1 block w-full rounded-xl border border-black/15 px-3 py-2 text-base font-normal" />
                  </label>
                  {result?.error && <p role="alert" className="font-semibold text-[#B4233A]">{msg(result.error, lang)}</p>}
                  <button type="submit" disabled={busy || cents < 100 || !file} className="h-12 w-full rounded-full font-semibold disabled:opacity-50" style={{ background: accent, color: onAccent }}>
                    {busy ? t("Enviando…", "Sending…") : t("Enviar presente com comprovante", "Send gift with receipt")}
                  </button>
                </form>
              )}
            </li>
          </ol>
        </>
      )}
    </div>
  );
}
