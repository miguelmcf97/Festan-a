"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { fixEmailAction, forgotPasswordAction, resendCodeAction, resetPasswordAction, verifyEmailAction, type EmailFormState } from "@/app/email-actions";
import { KeepForm } from "./keep-form";
import { Alert, Button, Field, Input } from "./ui";
import { useLang } from "./i18n-client";
import { msg } from "@/lib/messages-en";

export function Feedback({ state }: { state: EmailFormState }) {
  const { lang } = useLang();
  if (state?.error) return <Alert tone="error">{msg(state.error, lang)}</Alert>;
  if (state?.ok) return <Alert tone="success">{msg(state.ok, lang)}</Alert>;
  return null;
}

/** Tela de confirmação: digitar o código, pedir outro e corrigir o e-mail digitado errado. */
export function VerifyEmailForms({ next, hasActiveCode }: { next?: string; hasActiveCode: boolean }) {
  const { t } = useLang();
  const [vState, verify, verifying] = useActionState(verifyEmailAction, undefined);
  const [rState, resend, resending] = useActionState(resendCodeAction, undefined);
  const [fState, fix, fixing] = useActionState(fixEmailAction, undefined);
  const [showFix, setShowFix] = useState(false);
  const codeSent = hasActiveCode || Boolean(rState?.ok) || Boolean(fState?.ok);
  return (
    <div className="space-y-6">
      {codeSent ? (
        <KeepForm action={verify} className="space-y-4">
          <input type="hidden" name="next" value={next ?? ""} />
          <Field label={t("Código de 6 números", "6-digit code")} htmlFor="code">
            <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required className="text-center text-2xl tracking-[0.4em]" />
          </Field>
          <Feedback state={vState} />
          <Button type="submit" className="w-full" disabled={verifying}>{verifying ? t("Conferindo…", "Checking…") : t("Confirmar e-mail", "Confirm email")}</Button>
        </KeepForm>
      ) : (
        <Alert tone="info">{t("Clique em “Enviar código” para receber o código no seu e-mail.", "Click “Send code” to get the code in your email.")}</Alert>
      )}
      <form action={resend} className="space-y-2">
        <Feedback state={rState} />
        <Button type="submit" variant={codeSent ? "outline" : "primary"} className="w-full" disabled={resending}>
          {resending ? t("Enviando…", "Sending…") : codeSent ? t("Enviar novo código", "Send a new code") : t("Enviar código", "Send code")}
        </Button>
      </form>
      <div className="border-t border-line pt-4 text-sm">
        {!showFix ? (
          <button type="button" onClick={() => setShowFix(true)} className="font-semibold text-pitanga">{t("Digitei o e-mail errado", "I typed the wrong email")}</button>
        ) : (
          <KeepForm action={fix} className="space-y-3">
            <Field label={t("E-mail correto", "Correct email")} htmlFor="fix-email"><Input id="fix-email" name="email" type="email" autoComplete="email" required /></Field>
            <Feedback state={fState} />
            <Button type="submit" variant="outline" disabled={fixing}>{fixing ? t("Salvando…", "Saving…") : t("Corrigir e enviar código", "Fix and send code")}</Button>
          </KeepForm>
        )}
        <p className="mt-3 text-ink-soft">{t("Não chegou? Confira a caixa de spam e as abas Promoções/Atualizações.", "Didn't arrive? Check spam and the Promotions/Updates tabs.")}</p>
      </div>
    </div>
  );
}

export function ForgotPasswordForm() {
  const { t } = useLang();
  const [state, action, pending] = useActionState(forgotPasswordAction, undefined);
  return (
    <KeepForm action={action} className="space-y-4">
      <Field label={t("E-mail da conta", "Account email")} htmlFor="email"><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Feedback state={state} />
      <Button type="submit" className="w-full" disabled={pending}>{pending ? t("Enviando…", "Sending…") : t("Enviar link", "Send link")}</Button>
      <p className="text-center text-sm text-ink-soft"><Link href="/entrar" className="font-semibold text-pitanga">{t("Voltar para Entrar", "Back to sign in")}</Link></p>
    </KeepForm>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const { t } = useLang();
  const [state, action, pending] = useActionState(resetPasswordAction, undefined);
  return (
    <KeepForm action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Field label={t("Nova senha", "New password")} htmlFor="password" hint={t("Mínimo de 8 caracteres.", "At least 8 characters.")}><Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required /></Field>
      <Field label={t("Repita a nova senha", "Repeat the new password")} htmlFor="confirm"><Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required /></Field>
      <Feedback state={state} />
      <Button type="submit" className="w-full" disabled={pending}>{pending ? t("Salvando…", "Saving…") : t("Salvar nova senha", "Save new password")}</Button>
    </KeepForm>
  );
}
