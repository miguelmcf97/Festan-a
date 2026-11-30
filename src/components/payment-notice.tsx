"use client";
import { Alert } from "./ui";
import { useLang } from "./i18n-client";

/** Item 10 do teste: orientação clara de que o pagamento é combinado direto entre as partes nesta fase. */
export function PaymentNotice({ who }: { who: "consumer" | "provider" }) {
  const { t } = useLang();
  return (
    <Alert tone="info">
      <p className="font-semibold">{t("Como funciona o pagamento", "How payment works")}</p>
      <p className="mt-1">
        {who === "consumer"
          ? t(
              "Nesta fase, a Planfest não processa pagamentos. O pagamento (sinal, Pix, transferência ou cartão) é combinado diretamente com o fornecedor, depois que ele confirmar a contratação — os contatos aparecem aqui nesse momento. Nunca pague antes da confirmação.",
              "At this stage, Planfest does not process payments. Payment (deposit, Pix, bank transfer or card) is arranged directly with the vendor after they confirm the booking — their contact details appear here at that point. Never pay before the confirmation.",
            )
          : t(
              "Nesta fase, a Planfest não processa pagamentos. Combine sinal e forma de pagamento diretamente com o cliente depois de confirmar a contratação; escreva as condições na proposta para o cliente saber antes de aceitar.",
              "At this stage, Planfest does not process payments. Agree on the deposit and payment method directly with the customer after you confirm the booking; put the terms in your proposal so the customer knows before accepting.",
            )}
      </p>
    </Alert>
  );
}
