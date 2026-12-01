/**
 * Ajustes determinísticos na resposta da IA (não dependem do modelo obedecer ao prompt).
 */
import { makeT, type Lang } from "@/lib/i18n";

const OFFER_RE =
  /^(posso|quer que eu|se quiser|me (diga|conta|conte|avise|fala|fale)|gostaria que eu|deseja que eu|é só me|basta me|caso queira|i can|would you like|want me to|let me know|just tell me|if you want)/i;

/**
 * Na última mensagem disponível, a resposta não pode terminar com pergunta nem oferecer algo que
 * dependa de outra mensagem ("posso buscar buffet…"). Remove essas frases e fecha com a orientação final.
 */
export function finalizeLastReply(reply: string, lang: Lang = "pt"): string {
  const t = makeT(lang);
  const paragraphs = reply
    .split(/\n{2,}/)
    .map((p) =>
      p
        .split(/(?<=[.!?…])\s+/)
        .filter((s) => {
          const clean = s.trim().replace(/^[\-•*\d.)\s]+/, "");
          if (!clean) return false;
          if (/\?\s*$/.test(clean)) return false;
          if (OFFER_RE.test(clean)) return false;
          return true;
        })
        .join(" ")
        .trim(),
    )
    .filter(Boolean);
  paragraphs.push(
    t(
      "Esta foi sua última mensagem com a assistente. Seu planejamento fica salvo: revise os cards e peça orçamentos, ou busque mais opções no catálogo de fornecedores.",
      "This was your last message with the assistant. Your plan stays saved: review the cards and request quotes, or browse more options in the vendor catalog.",
    ),
  );
  return paragraphs.join("\n\n");
}

/** Valores "R$ …" citados num texto, em centavos ("R$ 4.650", "R$ 1.234,56", "R$ 8 mil", "R$ 6,6 mil"). */
export function amountsInText(text: string): number[] {
  const out: number[] = [];
  const re = /R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(\s*mil\b)?/gi;
  for (const m of text.matchAll(re)) {
    const int = Number(m[1].replace(/\./g, ""));
    const dec = m[2] ? Number(m[2].padEnd(2, "0")) : 0;
    let cents = int * 100 + dec;
    if (m[3]) cents = Math.round((int + dec / 100) * 1000 * 100);
    out.push(cents);
  }
  return out;
}

const SELF_CORRECTION = /\b(corrijo|corrigindo|correção|me enganei|errei|minha mensagem anterior|i made a mistake|correcting my previous|my previous message)\b/i;

/**
 * Princípio 2 do projeto: números vêm do servidor. Remove da resposta da IA as frases com valores em
 * reais que não constam do planejamento, dos fornecedores encontrados ou do que a pessoa escreveu
 * (ex.: "cerca de R$ 4.650" inventado), e as frases em que a IA "corrige" números anteriores.
 * Tolerância: 2% ou R$ 50 (arredondamentos).
 */
export function stripUnbackedAmounts(reply: string, allowedCents: number[]): { text: string; removed: string[] } {
  const ok = (v: number) => allowedCents.some((a) => Math.abs(v - a) <= Math.max(5000, a * 0.02));
  const removed: string[] = [];
  const text = reply
    .split(/\n{2,}/)
    .map((p) =>
      p
        .split(/(?<=[.!?…])\s+/)
        .filter((s) => {
          const bad = amountsInText(s).some((v) => !ok(v)) || SELF_CORRECTION.test(s);
          if (bad) removed.push(s);
          return !bad;
        })
        .join(" ")
        .trim(),
    )
    .filter(Boolean)
    .join("\n\n");
  return { text, removed };
}
