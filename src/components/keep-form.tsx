"use client";
import { useTransition, type ComponentProps, type FormEvent } from "react";

/**
 * Formulário que NÃO apaga o que foi digitado quando o servidor devolve erro.
 * O React 19 limpa formulários enviados por `action={...}`; aqui o envio passa por onSubmit
 * (a validação nativa do navegador continua valendo) e a ação roda numa transição, sem reset.
 * Aceita a ação do useActionState ou uma Server Action comum (inclusive as que redirecionam).
 */
export function KeepForm({
  action,
  onPendingChange,
  ...props
}: Omit<ComponentProps<"form">, "action" | "onSubmit"> & {
  action: (fd: FormData) => unknown;
  onPendingChange?: (pending: boolean) => void;
}) {
  const [pending, start] = useTransition();
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    onPendingChange?.(true);
    start(async () => {
      try {
        await action(fd);
      } finally {
        onPendingChange?.(false);
      }
    });
  }
  return <form {...props} onSubmit={onSubmit} aria-busy={pending || undefined} />;
}
