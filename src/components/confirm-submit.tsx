"use client";
import { useState } from "react";
import { Button } from "./ui";

/** Caixa de confirmação + botão que só fica ativo depois de marcada (o servidor também confere). */
export function ConfirmSubmit({ name, label, button, ariaLabel }: { name: string; label: string; button: string; ariaLabel?: string }) {
  const [on, setOn] = useState(false);
  return (
    <>
      <label className="flex max-w-56 items-start gap-1.5 text-left text-xs text-ink-soft">
        <input type="checkbox" name={name} required checked={on} onChange={(e) => setOn(e.target.checked)} className="mt-0.5 accent-pitanga" />
        {label}
      </label>
      <Button size="sm" variant="dark" disabled={!on} aria-label={ariaLabel} title={on ? undefined : label}>
        {button}
      </Button>
    </>
  );
}
