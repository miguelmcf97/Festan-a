"use client";
import { useActionState, useState } from "react";
import type { GuestResult } from "@/app/convite/[token]/actions";
import { useLang } from "../i18n-client";
import { msg } from "@/lib/messages-en";

type Guest = { name: string; maxCompanions: number; rsvp: "PENDING" | "YES" | "NO"; companions: number; companionNames: string | null; message: string | null };

/** Confirmação de presença do convidado (com acompanhantes e mensagem aos anfitriões). */
export function RsvpForm({ action, token, guest, open, accent, deadlineLabel }: { action: (p: GuestResult, fd: FormData) => Promise<GuestResult>; token: string; guest: Guest; open: boolean; accent: string; deadlineLabel: string | null }) {
  const { lang, t } = useLang();
  const [state, dispatch, pending] = useActionState(action, undefined);
  const [choice, setChoice] = useState<"YES" | "NO" | null>(guest.rsvp === "PENDING" ? null : guest.rsvp);
  const answered = guest.rsvp !== "PENDING";

  if (!open)
    return (
      <p className="rounded-2xl bg-white/70 p-4">
        {answered
          ? guest.rsvp === "YES"
            ? t(`Sua presença está confirmada${guest.companions ? ` com ${guest.companions} ${guest.companions === 1 ? "acompanhante" : "acompanhantes"}` : ""}.`, `Your attendance is confirmed${guest.companions ? ` with ${guest.companions} ${guest.companions === 1 ? "guest" : "guests"}` : ""}.`)
            : t("Você avisou que não vai. Obrigado!", "You let them know you can't come. Thank you!")
          : t("O prazo para confirmar presença terminou. Fale direto com os anfitriões.", "The RSVP deadline has passed. Talk to the hosts directly.")}
      </p>
    );

  return (
    <form action={dispatch} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {answered && !state?.ok && (
        <p className="text-sm">{guest.rsvp === "YES" ? t("Você já confirmou presença. Pode mudar a resposta abaixo.", "You already confirmed. You can change your answer below.") : t("Você avisou que não vai. Pode mudar a resposta abaixo.", "You said you can't come. You can change your answer below.")}</p>
      )}
      <fieldset>
        <legend className="sr-only">{t("Você vai?", "Are you coming?")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["YES", "NO"] as const).map((v) => (
            <label key={v} className="cursor-pointer">
              <input type="radio" name="rsvp" value={v} className="peer sr-only" checked={choice === v} onChange={() => setChoice(v)} required />
              <span className="flex min-h-12 items-center justify-center rounded-2xl border-2 border-current/20 bg-white px-3 text-center font-semibold text-[#2A1846] peer-checked:border-[var(--accent)] peer-checked:bg-[var(--accent)] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)]" style={{ ["--accent" as string]: accent }}>
                {v === "YES" ? t("Vou, com certeza!", "I'll be there!") : t("Não vou conseguir", "I can't make it")}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {choice === "YES" && guest.maxCompanions > 0 && (
        <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
          <label className="block text-sm font-semibold">
            {t("Acompanhantes", "Plus-ones")}
            <select name="companions" defaultValue={guest.companions} className="mt-1 block h-12 w-full rounded-xl border border-black/15 bg-white px-3 text-base text-[#2A1846]">
              {Array.from({ length: guest.maxCompanions + 1 }, (_, i) => <option key={i} value={i}>{i}</option>)}
            </select>
            <span className="mt-1 block text-xs font-normal opacity-75">{t(`Seu convite vale para você + ${guest.maxCompanions}.`, `Your invite is for you + ${guest.maxCompanions}.`)}</span>
          </label>
          <label className="block text-sm font-semibold">
            {t("Nomes dos acompanhantes (opcional)", "Plus-one names (optional)")}
            <input name="companionNames" defaultValue={guest.companionNames ?? ""} maxLength={300} className="mt-1 block h-12 w-full rounded-xl border border-black/15 bg-white px-3 text-base text-[#2A1846]" />
          </label>
        </div>
      )}
      <label className="block text-sm font-semibold">
        {t("Mensagem para os anfitriões (opcional)", "Message to the hosts (optional)")}
        <textarea name="message" rows={3} maxLength={600} defaultValue={guest.message ?? ""} className="mt-1 block w-full rounded-xl border border-black/15 bg-white px-3 py-2 text-base text-[#2A1846]" />
      </label>
      {deadlineLabel && <p className="text-xs opacity-75">{t(`Responda até ${deadlineLabel}.`, `Please reply by ${deadlineLabel}.`)}</p>}
      {state?.error && <p role="alert" className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-[#B4233A]">{msg(state.error, lang)}</p>}
      {state?.ok && <p role="status" className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-[#0F8A68]">{msg(state.ok, lang)}</p>}
      <button type="submit" disabled={pending || !choice} className="h-12 w-full rounded-full px-6 font-semibold text-white disabled:opacity-50 sm:w-auto" style={{ background: accent }}>
        {pending ? t("Enviando…", "Sending…") : answered ? t("Atualizar resposta", "Update answer") : t("Enviar resposta", "Send answer")}
      </button>
    </form>
  );
}
