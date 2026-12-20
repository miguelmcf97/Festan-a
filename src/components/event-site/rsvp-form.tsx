"use client";
import { useActionState, useState } from "react";
import { Check, Copy, Hourglass, PartyPopper } from "lucide-react";
import type { GuestResult } from "@/app/convite/[token]/actions";
import { msg } from "@/lib/messages-en";
import { useLang } from "../i18n-client";

export type RsvpGuest = {
  name: string; token: string; viaLink: boolean; maxCompanions: number; rsvp: "PENDING" | "YES" | "NO"; approval: "PENDING" | "APPROVED" | "DECLINED";
  companions: number; companionNames: string | null; message: string | null;
};

const field = "mt-1 block w-full rounded-xl border border-black/15 bg-white px-3 text-base text-[#2A1846] focus:outline-2 focus:outline-[var(--pg-accent)]";

/**
 * Confirmação de presença. Pelo LINK DA FESTA a pessoa informa o nome; a presença fica aguardando a aprovação
 * do anfitrião. Pelo LINK PESSOAL (convite cadastrado) o nome já vem e não precisa de aprovação.
 */
export function RsvpForm({
  action, token, siteId, guest, maxCompanions, open, accent, onAccent, deadlineLabel, personalLink,
}: {
  action: (p: GuestResult, fd: FormData) => Promise<GuestResult>;
  token: string; siteId: string; guest: RsvpGuest | null; maxCompanions: number; open: boolean; accent: string; onAccent: string; deadlineLabel: string | null; personalLink: string | null;
}) {
  const { lang, t } = useLang();
  const [state, dispatch, pending] = useActionState(action, undefined);
  const [choice, setChoice] = useState<"YES" | "NO" | null>(guest && guest.rsvp !== "PENDING" ? guest.rsvp : null);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const answered = Boolean(guest && guest.rsvp !== "PENDING");

  // Situação de quem já respondeu
  const status = guest && answered && (
    <div className="flex items-start gap-3 rounded-2xl bg-black/[.04] p-4">
      {guest.rsvp === "YES" && guest.approval === "PENDING" ? <Hourglass className="mt-0.5 size-5 shrink-0" style={{ color: accent }} aria-hidden /> : <PartyPopper className="mt-0.5 size-5 shrink-0" style={{ color: accent }} aria-hidden />}
      <div>
        <p className="font-semibold">
          {guest.rsvp === "NO"
            ? t(`${guest.name.split(" ")[0]}, você avisou que não vai. Obrigado!`, `${guest.name.split(" ")[0]}, you said you can't come. Thank you!`)
            : guest.approval === "PENDING"
              ? t(`${guest.name.split(" ")[0]}, recebemos sua resposta!`, `${guest.name.split(" ")[0]}, we got your reply!`)
              : guest.approval === "DECLINED"
                ? t("Os anfitriões não conseguiram confirmar sua presença desta vez.", "The hosts couldn't confirm your attendance this time.")
                : t(`Presença confirmada, ${guest.name.split(" ")[0]}!`, `You're confirmed, ${guest.name.split(" ")[0]}!`)}
        </p>
        <p className="text-sm opacity-80">
          {guest.rsvp === "YES" && guest.approval === "PENDING" && t("Agora é só aguardar a confirmação dos anfitriões.", "Now just wait for the hosts to confirm.")}
          {guest.rsvp === "YES" && guest.approval === "APPROVED" && (guest.companions ? t(`Você e mais ${guest.companions}${guest.companionNames ? ` (${guest.companionNames})` : ""}.`, `You plus ${guest.companions}${guest.companionNames ? ` (${guest.companionNames})` : ""}.`) : t("Só você.", "Just you."))}
          {guest.rsvp === "YES" && guest.approval === "DECLINED" && t("A lista desta festa é limitada. Se tiver dúvidas, fale direto com eles.", "The guest list is limited. If in doubt, talk to them directly.")}
        </p>
      </div>
    </div>
  );

  if (!open)
    return (
      <div className="space-y-3">
        {status}
        {!answered && <p className="rounded-2xl bg-black/[.04] p-4">{t("O prazo para confirmar presença terminou. Fale direto com os anfitriões.", "The RSVP deadline has passed. Talk to the hosts directly.")}</p>}
      </div>
    );

  if (answered && !editing && !state?.error)
    return (
      <div className="space-y-4">
        {state?.ok && <p role="status" className="rounded-xl px-3 py-2 text-sm font-semibold" style={{ background: `${accent}1F`, color: "inherit" }}>{msg(state.ok, lang)}</p>}
        {status}
        {guest && guest.approval !== "DECLINED" && (
          <button type="button" onClick={() => setEditing(true)} className="min-h-11 text-sm font-semibold underline underline-offset-4">{t("Mudar minha resposta", "Change my answer")}</button>
        )}
        {guest?.viaLink && personalLink && (
          <div className="rounded-2xl border border-black/10 p-4 text-sm">
            <p className="font-semibold">{t("Quer mudar a resposta em outro aparelho?", "Want to change your answer on another device?")}</p>
            <p className="opacity-80">{t("Guarde seu link pessoal:", "Keep your personal link:")}</p>
            <button
              type="button"
              onClick={async () => { await navigator.clipboard?.writeText(personalLink).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2500); }}
              className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-black/15 bg-white px-4 font-semibold text-[#2A1846]"
            >
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} {copied ? t("Link copiado", "Link copied") : t("Copiar meu link", "Copy my link")}
            </button>
          </div>
        )}
      </div>
    );

  return (
    <form action={dispatch} className="space-y-4" onSubmit={() => setEditing(false)}>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="siteId" value={siteId} />
      {/* campo-isca: pessoas não veem; robôs preenchem */}
      <div className="absolute -left-[9999px]" aria-hidden><label>Site<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {(!guest || guest.viaLink) && (
        <label className="block text-sm font-semibold">
          {t("Seu nome completo", "Your full name")}
          <input name="name" required minLength={2} maxLength={80} autoComplete="name" defaultValue={guest?.name ?? ""} className={`${field} h-12`} />
        </label>
      )}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">{t("Você vai?", "Are you coming?")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["YES", "NO"] as const).map((v) => (
            <label key={v} className="cursor-pointer">
              <input type="radio" name="rsvp" value={v} className="peer sr-only" checked={choice === v} onChange={() => setChoice(v)} required />
              <span
                className="flex min-h-12 items-center justify-center rounded-2xl border-2 border-black/10 bg-white px-3 text-center font-semibold text-[#2A1846] peer-checked:border-[var(--accent)] peer-checked:bg-[var(--accent)] peer-checked:text-[var(--on)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)]"
                style={{ ["--accent" as string]: accent, ["--on" as string]: onAccent }}
              >
                {v === "YES" ? t("Vou, com certeza!", "I'll be there!") : t("Não vou conseguir", "I can't make it")}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {choice === "YES" && maxCompanions > 0 && (
        <div className="grid gap-3 sm:grid-cols-[170px_1fr]">
          <label className="block text-sm font-semibold">
            {t("Acompanhantes", "Plus-ones")}
            <select name="companions" defaultValue={guest?.companions ?? 0} className={`${field} h-12`}>
              {Array.from({ length: maxCompanions + 1 }, (_, i) => <option key={i} value={i}>{i === 0 ? t("Só eu", "Just me") : `+ ${i}`}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            {t("Nomes de quem vai com você", "Names of who's coming with you")}
            <input name="companionNames" defaultValue={guest?.companionNames ?? ""} maxLength={300} placeholder={t("Ex.: Pedro (marido), Bia (filha, 6 anos)", "E.g. Pedro (husband), Bia (daughter, 6)")} className={`${field} h-12`} />
          </label>
        </div>
      )}
      <label className="block text-sm font-semibold">
        {t("Mensagem para os anfitriões (opcional)", "Message to the hosts (optional)")}
        <textarea name="message" rows={3} maxLength={600} defaultValue={guest?.message ?? ""} className={`${field} py-2`} />
      </label>
      {(!guest || guest.viaLink) && choice === "YES" && <p className="text-xs opacity-75">{t("Os anfitriões confirmam cada presença. Você vê a confirmação aqui, neste mesmo link.", "The hosts confirm each RSVP. You'll see the confirmation here, on this same link.")}</p>}
      {deadlineLabel && <p className="text-xs opacity-75">{t(`Responda até ${deadlineLabel}.`, `Please reply by ${deadlineLabel}.`)}</p>}
      {state?.error && <p role="alert" className="rounded-xl bg-[#FDECEE] px-3 py-2 text-sm font-semibold text-[#B4233A]">{msg(state.error, lang)}</p>}
      <button type="submit" disabled={pending || !choice} className="h-12 w-full rounded-full px-6 font-semibold disabled:opacity-50 sm:w-auto" style={{ background: accent, color: onAccent }}>
        {pending ? t("Enviando…", "Sending…") : answered ? t("Atualizar resposta", "Update answer") : t("Enviar resposta", "Send answer")}
      </button>
    </form>
  );
}
