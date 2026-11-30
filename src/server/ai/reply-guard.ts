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
