"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Gift, X } from "lucide-react";
import type { GuestResult } from "@/app/convite/[token]/actions";
import { pixPayload } from "@/lib/pix";
import { msg } from "@/lib/messages-en";
import { useLang } from "../i18n-client";

type GiftItem = { id: string; name: string; description: string | null; amount: number | null };
type Pix = { key: string; name: string; city: string };

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * Lista de presentes em dinheiro. O convidado escolhe, paga com o Pix do anfitrião (QR ou copia e cola)
 * e depois informa que fez o Pix. Ninguém além dos anfitriões vê quem presenteou ou o valor.
 */
export function GiftPix({ gifts, pix, action, token, guestName, accent, preview }: { gifts: GiftItem[]; pix: Pix | null; action?: (p: GuestResult, fd: FormData) => Promise<GuestResult>; token?: string; guestName?: string; accent: string; preview?: boolean }) {
  const { t } = useLang();
  const [open, setOpen] = useState<GiftItem | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  const free: GiftItem = { id: "", name: t("Presente em dinheiro (valor livre)", "Cash gift (any amount)"), description: null, amount: null };

  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2">
        {[...gifts, free].map((g) => (
          <li key={g.id || "livre"} className="flex flex-col rounded-2xl bg-white p-4 text-[#2A1846] shadow-sm">
            <p className="font-display text-lg font-bold">{g.name}</p>
            {g.description && <p className="mt-1 text-sm text-[#6B5B85]">{g.description}</p>}
            <p className="mt-2 font-semibold">{g.amount ? brl(g.amount) : t("Você escolhe o valor", "You choose the amount")}</p>
            <button type="button" disabled={!pix} onClick={() => setOpen(g)} className="mt-3 inline-flex h-11 items-center justify-center gap-2 self-start rounded-full px-5 text-sm font-semibold text-white disabled:opacity-50" style={{ background: accent }}>
              <Gift className="size-4" aria-hidden /> {t("Presentear", "Give this gift")}
            </button>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} onClose={() => setOpen(null)} aria-labelledby="gift-title" className="m-0 mt-auto w-full max-w-none rounded-t-3xl bg-white p-0 text-[#2A1846] backdrop:bg-black/50 sm:m-auto sm:max-w-md sm:rounded-3xl">
        {open && pix && <GiftDialog gift={open} pix={pix} action={action} token={token} guestName={guestName} accent={accent} preview={preview} onClose={() => setOpen(null)} />}
      </dialog>
    </>
  );
}

function GiftDialog({ gift, pix, action, token, guestName, accent, preview, onClose }: { gift: GiftItem; pix: Pix; action?: (p: GuestResult, fd: FormData) => Promise<GuestResult>; token?: string; guestName?: string; accent: string; preview?: boolean; onClose: () => void }) {
  const { lang, t } = useLang();
  const [value, setValue] = useState(gift.amount ? String(gift.amount / 100) : "");
  const cents = Math.round(Number(value.replace(/\./g, "").replace(",", ".")) * 100) || 0;
  const code = cents >= 100 ? pixPayload({ key: pix.key, name: pix.name, city: pix.city, amountCents: cents }) : null;
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [state, dispatch, pending] = useActionState(action ?? (async () => undefined), undefined);
  useEffect(() => {
    if (!code) return setQr(null);
    QRCode.toDataURL(code, { margin: 1, width: 240 }).then(setQr).catch(() => setQr(null));
  }, [code]);

  return (
    <div className="max-h-[90dvh] overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
      <div className="flex items-start justify-between gap-3">
        <h2 id="gift-title" className="font-display text-xl font-bold">{gift.name}</h2>
        <button type="button" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/5" aria-label={t("Fechar", "Close")}><X className="size-5" /></button>
      </div>
      {state?.ok ? (
        <div className="mt-4 space-y-4">
          <p role="status" className="rounded-2xl bg-[#EAF7F1] p-4 font-semibold text-[#0F8A68]">{msg(state.ok, lang)}</p>
          <button type="button" onClick={onClose} className="h-12 w-full rounded-full font-semibold text-white" style={{ background: accent }}>{t("Fechar", "Close")}</button>
        </div>
      ) : (
        <>
          {gift.amount == null && (
            <label className="mt-3 block text-sm font-semibold">
              {t("Valor do presente (R$)", "Gift amount (R$)")}
              <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="100,00" className="mt-1 block h-12 w-full rounded-xl border border-black/15 px-3 text-base" />
            </label>
          )}
          {gift.amount != null && <p className="mt-1 text-lg font-semibold">{brl(gift.amount)}</p>}
          <ol className="mt-4 space-y-4 text-sm">
            <li>
              <p className="font-semibold">1. {t("Pague com Pix no app do seu banco", "Pay with Pix in your bank app")}</p>
              {code ? (
                <div className="mt-2 flex flex-col items-center gap-3 rounded-2xl bg-[#FBF7F2] p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {qr && <img src={qr} alt={t("QR Code do Pix", "Pix QR code")} className="size-48 rounded-lg bg-white p-1" />}
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard?.writeText(code).catch(() => {});
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2500);
                    }}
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
              <p className="font-semibold">2. {t("Avise os anfitriões", "Let the hosts know")}</p>
              <p className="text-[#6B5B85]">{t("Só os anfitriões veem quem presenteou e o valor.", "Only the hosts see who gave and how much.")}</p>
              {preview ? (
                <p className="mt-2 rounded-xl bg-[#FFF7E0] p-3 text-[#6b4800]">{t("Prévia: os convidados avisam por aqui depois do Pix.", "Preview: guests confirm here after the Pix.")}</p>
              ) : (
                <form action={dispatch} className="mt-2 space-y-3">
                  <input type="hidden" name="token" value={token} />
                  <input type="hidden" name="giftId" value={gift.id} />
                  <input type="hidden" name="amount" value={(cents / 100).toFixed(2).replace(".", ",")} />
                  <label className="block font-semibold">
                    {t("Seu nome", "Your name")}
                    <input name="guestName" defaultValue={guestName} required maxLength={80} className="mt-1 block h-12 w-full rounded-xl border border-black/15 px-3 text-base font-normal" />
                  </label>
                  <label className="block font-semibold">
                    {t("Recado (opcional)", "Note (optional)")}
                    <textarea name="message" rows={2} maxLength={400} className="mt-1 block w-full rounded-xl border border-black/15 px-3 py-2 text-base font-normal" />
                  </label>
                  {state?.error && <p role="alert" className="font-semibold text-[#B4233A]">{msg(state.error, lang)}</p>}
                  <button type="submit" disabled={pending || cents < 100} className="h-12 w-full rounded-full font-semibold text-white disabled:opacity-50" style={{ background: accent }}>
                    {pending ? t("Enviando…", "Sending…") : t("Já fiz o Pix", "I've sent the Pix")}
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
