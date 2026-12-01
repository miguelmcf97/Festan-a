"use client";
import { useActionState, type ReactNode } from "react";
import { KeepForm } from "./keep-form";
import { Feedback } from "./email-forms";
import { Button } from "./ui";

type State = { error?: string; ok?: string } | undefined;

/** Formulário de Server Action com retorno { error } ou { ok } exibido junto ao botão (sem perder o que foi digitado). */
export function ActionForm({
  action,
  children,
  submit,
  pendingLabel,
  variant = "primary",
  className,
}: {
  action: (prev: State, fd: FormData) => Promise<State>;
  children: ReactNode;
  submit: string;
  pendingLabel: string;
  variant?: "primary" | "outline" | "dark" | "ghost";
  className?: string;
}) {
  const [state, dispatch, pending] = useActionState(action, undefined);
  return (
    <KeepForm action={dispatch} className={className ?? "space-y-4"}>
      {children}
      <Feedback state={state} />
      <Button type="submit" variant={variant} disabled={pending}>{pending ? pendingLabel : submit}</Button>
    </KeepForm>
  );
}
