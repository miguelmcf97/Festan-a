"use client";
import { useState } from "react";
import { useLang } from "@/components/i18n-client";

/** "Esta resposta ajudou?" — avaliação de uma resposta da IA, guardada para melhorar a assistente. */
export function AnswerFeedback({ messageId, initial }: { messageId: string; initial?: number | null }) {
  const { t } = useLang();
  const [value, setValue] = useState<number | null>(initial ?? null);
  const [askNote, setAskNote] = useState(false);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "sent" | "error">(initial ? "sent" : "idle");

  async function send(v: 1 | -1, n?: string) {
    setState("saving");
    try {
      const res = await fetch("/api/ai/avaliacao", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messageId, value: v, note: n }) });
      if (!res.ok) throw new Error();
      setValue(v);
      setState("sent");
    } catch {
      setState("error");
    }
  }

  if (state === "sent" && !askNote)
    return <p className="text-xs text-ink-soft">{value === 1 ? t("Obrigado pela avaliação!", "Thanks for the feedback!") : t("Obrigado! Vamos usar isso para melhorar.", "Thanks! We'll use this to improve.")}</p>;

  if (askNote)
    return (
      <form
        className="flex max-w-[92%] flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          setAskNote(false);
          void send(-1, note);
        }}
      >
        <label htmlFor={`fb-${messageId}`} className="sr-only">{t("O que faltou nesta resposta?", "What was missing in this answer?")}</label>
        <input
          id={`fb-${messageId}`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          placeholder={t("O que faltou? (opcional)", "What was missing? (optional)")}
          className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2 text-sm"
        />
        <button type="submit" className="rounded-xl bg-ink px-3 py-2 text-sm font-semibold text-white">{t("Enviar", "Send")}</button>
      </form>
    );

  return (
    <div className="flex items-center gap-2 text-xs text-ink-soft">
      <span>{t("Esta resposta ajudou?", "Was this answer helpful?")}</span>
      <button type="button" disabled={state === "saving"} onClick={() => send(1)} className="rounded-full border border-line px-2.5 py-1 font-semibold hover:bg-surface" aria-label={t("Sim, ajudou", "Yes, it helped")}>👍 {t("Sim", "Yes")}</button>
      <button type="button" disabled={state === "saving"} onClick={() => setAskNote(true)} className="rounded-full border border-line px-2.5 py-1 font-semibold hover:bg-surface" aria-label={t("Não ajudou", "It didn't help")}>👎 {t("Não", "No")}</button>
      {state === "error" && <span className="text-pitanga-dark">{t("Não deu para salvar. Tente de novo.", "Couldn't save. Try again.")}</span>}
    </div>
  );
}
