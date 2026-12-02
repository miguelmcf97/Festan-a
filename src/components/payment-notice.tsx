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
              "Nesta fase, a Planfest não processa pagamentos. Sinal e forma de pagamento (Pix, transferência ou cartão) são combinados diretamente com o fornecedor, pelas mensagens desta solicitação, depois que ele confirmar a contratação. Nunca pague antes da confirmação.",
              "At this stage, Planfest does not process payments. The deposit and payment method (Pix, bank transfer or card) are agreed directly with the vendor, in the messages on this request, after they confirm the booking. Never pay before the confirmation.",
            )
          : t(
              "Nesta fase, a Planfest não processa pagamentos. Escreva sinal, forma de pagamento e prazos na sua proposta, para o cliente saber antes de aceitar, e combine o pagamento diretamente com ele pelas mensagens desta solicitação, depois de confirmar a contratação. Se o cliente perguntar como pagar, é isso que vale responder.",
              "At this stage, Planfest does not process payments. Put the deposit, payment method and deadlines in your proposal so the customer knows before accepting, and arrange payment directly with them in the messages on this request after you confirm the booking. If the customer asks how to pay, this is the answer.",
            )}
      </p>
    </Alert>
  );
}
