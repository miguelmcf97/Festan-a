"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Send } from "lucide-react";
import type { AiUsage } from "@/server/services/ai-usage";
import { useLang } from "./i18n-client";

const EXAMPLES = {
  pt: [
    "Aniversário infantil para 80 pessoas em Jacarepaguá, com R$ 8 mil, brinquedos e churrasco",
    "Festa de 15 anos para 100 pessoas em Niterói, orçamento de R$ 12 mil",
    "Chá revelação para 30 pessoas em casa, na Tijuca",
  ],
  en: [
    "Kids' birthday party for 80 people in Jacarepaguá, R$ 8,000, bouncy castles and barbecue",
    "Sweet fifteen party for 100 people in Niterói, R$ 12,000 budget",
    "Gender reveal party for 30 people at home in Tijuca",
  ],
};

export function HeroPrompt({ usage, loggedIn }: { usage: AiUsage; loggedIn: boolean }) {
  const router = useRouter();
  const { lang, t } = useLang();
  const [text, setText] = useState("");
  const limitReached = loggedIn && usage.remaining !== null && usage.remaining <= 0;
  const go = (q: string) => {
    if (limitReached) return; // nunca descarta o texto: com o limite esgotado a caixa fica bloqueada
    router.push(`/planejar?q=${encodeURIComponent(q.trim())}`);
  };
  if (limitReached)
    return (
      <div className="rounded-3xl bg-white p-6 text-ink shadow-[0_10px_40px_-12px_rgba(42,24,70,0.45)]" role="status">
        <p className="font-display text-xl font-bold">{t("Suas mensagens com a assistente acabaram", "You have no messages left with the assistant")}</p>
        <p className="mt-1 text-ink-soft">
          {t(
            `Você já usou as ${usage.limit} mensagens disponíveis. Seus planejamentos continuam salvos e você pode pedir orçamentos direto no catálogo.`,
            `You have used all ${usage.limit} available messages. Your plans are still saved and you can request quotes directly from the catalog.`,
          )}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/fornecedores" className="inline-flex h-11 items-center rounded-full bg-ink px-5 font-semibold text-white hover:bg-ink-soft">{t("Ver fornecedores", "Browse vendors")}</Link>
          <Link href="/painel" className="inline-flex h-11 items-center rounded-full border border-line px-5 font-semibold hover:border-ink">{t("Meus planejamentos", "My plans")}</Link>
        </div>
      </div>
    );
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) go(text);
        }}
        className="rounded-3xl bg-white p-2 shadow-[0_10px_40px_-12px_rgba(42,24,70,0.45)]"
      >
        <label htmlFor="hero-q" className="sr-only">{t("Descreva sua festa", "Describe your party")}</label>
        <textarea
          id="hero-q"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (text.trim()) go(text);
            }
          }}
          rows={3}
          enterKeyHint="send"
          placeholder={t("Ex.: aniversário de 6 anos do meu filho para 80 pessoas, em Campo Grande, dia 14 de março, gastando até R$ 8 mil…", "E.g. my son’s 6th birthday for 80 people in Campo Grande on March 14, spending up to R$ 8,000…")}
          className="w-full resize-none rounded-2xl px-3 pt-3 text-base text-ink placeholder:text-ink-soft/60 focus:outline-none sm:px-4 sm:text-lg"
        />
        <div className="flex flex-col-reverse gap-2 px-1 pb-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-2">
          <p className="px-2 text-center text-xs text-ink-soft sm:px-0 sm:text-left" aria-live="polite">
            {!loggedIn
              ? t("A assistente é para quem tem conta: é grátis e seu texto fica guardado enquanto você se cadastra.", "The assistant is for account holders: it's free, and your text is kept while you sign up.")
              : usage.remaining !== null
              ? t(
                  `Você tem ${usage.remaining} de ${usage.limit} ${usage.limit === 1 ? "mensagem" : "mensagens"} com a assistente. Conte tudo numa mensagem só.`,
                  `You have ${usage.remaining} of ${usage.limit} ${usage.limit === 1 ? "message" : "messages"} with the assistant. Say it all in one message.`,
                )
              : t("Conte tudo numa mensagem só: tipo de festa, convidados, bairro, data e orçamento.", "Say it all in one message: party type, guests, neighborhood, date and budget.")}
          </p>
          <button className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-full bg-ink px-6 font-semibold text-white hover:bg-ink-soft disabled:opacity-60 sm:ml-auto sm:w-auto" disabled={!text.trim()}>
            {t("Planejar minha festa", "Plan my party")} <Send className="size-4" aria-hidden />
          </button>
        </div>
      </form>
      <p className="mt-4 text-xs font-semibold text-white/80 sm:hidden">{t("Ou toque num exemplo:", "Or tap an example:")}</p>
      {/* Celular: exemplos em faixa rolável (não empurram o resto da página para baixo) */}
      <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:mt-4 sm:flex-wrap sm:overflow-visible sm:px-0">
        {EXAMPLES[lang].map((ex) => (
          <button key={ex} type="button" onClick={() => go(ex)} className="w-64 shrink-0 rounded-2xl border border-white/40 bg-white/10 px-3.5 py-2 text-left text-sm text-white hover:bg-white/20 sm:w-auto sm:shrink sm:rounded-full sm:py-1.5">
            {ex}
          </button>
        ))}
      </div>
    </div>
  );
}
