import { formatDateTime } from "@/lib/format";
import type { Lang, T } from "@/lib/i18n";
import { StatefulForm, type ActionResult } from "./stateful-form";
import { Button, Textarea } from "./ui";

type Msg = { id: string; body: string; fromAdmin: boolean; createdAt: Date; readAt: Date | null; author: { name: string } | null };

/**
 * Conversa administração ↔ fornecedor. `viewer` decide de que lado ficam as bolhas.
 * O formulário mantém o texto se o envio falhar (StatefulForm).
 */
export function AdminThread({
  messages,
  viewer,
  action,
  providerId,
  lang,
  t,
  placeholder,
  prefill,
}: {
  messages: Msg[];
  viewer: "admin" | "provider";
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  providerId?: string;
  lang: Lang;
  t: T;
  placeholder: string;
  prefill?: string;
}) {
  return (
    <div className="flex flex-col gap-4">
      {messages.length === 0 ? (
        <p className="rounded-2xl bg-surface p-4 text-sm text-ink-soft">
          {viewer === "admin"
            ? t("Nenhuma mensagem ainda. Escreva abaixo para pedir o que falta no cadastro.", "No messages yet. Write below to ask for what is missing in the profile.")
            : t("Nenhuma mensagem ainda. Se tiver dúvidas sobre o seu cadastro, escreva para a equipe Planfest.", "No messages yet. If you have questions about your profile, write to the Planfest team.")}
        </p>
      ) : (
        <ol className="flex flex-col gap-3" aria-label={t("Mensagens", "Messages")}>
          {messages.map((m) => {
            const mine = (viewer === "admin") === m.fromAdmin;
            return (
              <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-3 ${mine ? "bg-ink text-white" : "bg-surface text-ink"}`}>
                  <p className={`text-xs font-semibold ${mine ? "text-white/75" : "text-ink-soft"}`}>
                    {m.fromAdmin ? t("Equipe Planfest", "Planfest team") : (m.author?.name ?? t("Fornecedor", "Vendor"))} · {formatDateTime(m.createdAt, lang)}
                  </p>
                  <p className="mt-1 whitespace-pre-line break-words text-[0.95rem]">{m.body}</p>
                  {mine && m.readAt && <p className="mt-1 text-right text-[11px] text-white/70">{t("Lida", "Read")}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <StatefulForm action={action} className="flex flex-col gap-2">
        {providerId && <input type="hidden" name="providerId" value={providerId} />}
        <label htmlFor="thread-body" className="text-sm font-semibold">{t("Sua mensagem", "Your message")}</label>
        <Textarea id="thread-body" name="body" rows={4} maxLength={2000} required placeholder={placeholder} defaultValue={prefill} />
        <div className="flex justify-end max-md:sticky max-md:bottom-[calc(var(--tabbar-h)+0.5rem)]">
          <Button type="submit" className="max-md:w-full">{t("Enviar mensagem", "Send message")}</Button>
        </div>
      </StatefulForm>
    </div>
  );
}
