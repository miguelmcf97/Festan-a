"use client";
import { useActionState, type ReactNode } from "react";
import { KeepForm } from "./keep-form";
import { Alert } from "./ui";
import { useLang } from "./i18n-client";
import { msg } from "@/lib/messages-en";

export type ActionResult = { error?: string } | undefined;

/**
 * Formulário de Server Action que devolve o erro em vez de redirecionar para `?erro=`.
 * (No Next, mudar a query string remonta a página e apagaria o que a pessoa digitou.)
 * Em caso de sucesso a ação pode redirecionar normalmente.
 */
export function StatefulForm({ action, children, className }: { action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>; children: ReactNode; className?: string }) {
  const [state, dispatch] = useActionState(action, undefined);
  const { lang } = useLang();
  return (
    <KeepForm action={dispatch} className={className}>
      {state?.error && (
        <div className="sm:col-span-2" role="alert">
          <Alert tone="error">{msg(state.error, lang)}</Alert>
        </div>
      )}
      {children}
    </KeepForm>
  );
}
