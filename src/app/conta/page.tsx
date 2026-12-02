import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { ActionForm } from "@/components/action-form";
import { Field, Input, PageTitle, Panel } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { legalInfo } from "@/lib/legal";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { getT } from "@/server/i18n";
import { changePasswordAction, deleteAccountAction, updateAccountAction } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Minha conta e meus dados", "My account and data"), robots: { index: false } };
}

export default async function Conta() {
  const me = await requireUser(undefined, "/conta");
  const { lang, t } = await getT();
  const u = (await db.query.users.findFirst({ where: eq(users.id, me.id), columns: { passwordHash: false } }))!;
  const legal = legalInfo();
  return (
    <div className="mx-auto max-w-3xl px-4 pt-10">
      <PageTitle title={t("Minha conta e meus dados", "My account and data")} subtitle={t("Seus dados pessoais, sua senha e seus direitos pela LGPD.", "Your personal data, your password and your rights under Brazil's LGPD.")} />
      <div className="space-y-6">
        <Panel>
          <h2 className="text-xl font-bold">{t("Dados da conta", "Account details")}</h2>
          <p className="mt-1 text-sm text-ink-soft">
            {t("E-mail", "Email")}: <strong>{u.email}</strong> · {u.emailVerifiedAt ? t("confirmado", "confirmed") : t("não confirmado", "not confirmed")} · {t("conta criada em", "created on")} {formatDate(u.createdAt, lang)}
          </p>
          <ActionForm action={updateAccountAction} submit={t("Salvar dados", "Save details")} pendingLabel={t("Salvando…", "Saving…")} className="mt-4 space-y-4">
            <Field label={t("Nome", "Name")} htmlFor="name"><Input id="name" name="name" defaultValue={u.name} autoComplete="name" required minLength={2} maxLength={80} /></Field>
            <Field label={t("Celular (opcional)", "Mobile (optional)")} htmlFor="phone"><Input id="phone" name="phone" type="tel" defaultValue={u.phone ?? ""} autoComplete="tel" maxLength={20} /></Field>
            <label className="flex gap-2.5 text-sm">
              <input type="checkbox" name="marketing" defaultChecked={u.marketingConsent} className="mt-1 size-4 accent-pitanga" />
              <span>{t("Quero receber dicas e novidades por e-mail. Você pode desmarcar quando quiser.", "Send me tips and news by email. You can uncheck it at any time.")}</span>
            </label>
          </ActionForm>
        </Panel>

        <Panel>
          <h2 className="text-xl font-bold">{t("Senha", "Password")}</h2>
          <ActionForm action={changePasswordAction} submit={t("Trocar senha", "Change password")} pendingLabel={t("Salvando…", "Saving…")} variant="outline" className="mt-4 space-y-4">
            <Field label={t("Senha atual", "Current password")} htmlFor="current"><Input id="current" name="current" type="password" autoComplete="current-password" required /></Field>
            <Field label={t("Nova senha", "New password")} htmlFor="password" hint={t("Mínimo de 8 caracteres.", "At least 8 characters.")}><Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required /></Field>
          </ActionForm>
        </Panel>

        <Panel>
          <h2 className="text-xl font-bold">{t("Baixar meus dados", "Download my data")}</h2>
          <p className="mt-1 text-sm text-ink-soft">{t("Um arquivo JSON com tudo o que guardamos sobre você: conta, eventos, conversas com a IA, solicitações, propostas, avaliações e registros de acesso.", "A JSON file with everything we keep about you: account, events, AI conversations, requests, proposals, reviews and access records.")}</p>
          <a href="/api/conta/exportar" className="mt-3 inline-block rounded-xl border border-line px-4 py-2.5 text-sm font-semibold hover:bg-surface" download>{t("Baixar meus dados", "Download my data")}</a>
        </Panel>

        <Panel>
          <h2 className="text-xl font-bold">{t("Excluir minha conta", "Delete my account")}</h2>
          <div className="mt-1 space-y-2 text-sm text-ink-soft">
            <p>{t("Apagamos seu nome, e-mail, celular, senha, conversas com a IA, notificações e, se você for fornecedor, fotos, documento enviado e contatos do perfil. O perfil sai do catálogo.", "We erase your name, email, phone, password, AI conversations, notifications and, for vendors, photos, uploaded document and profile contacts. The profile leaves the catalog.")}</p>
            <p>{t("Ficam guardados, sem seu nome e contato, os registros das solicitações, propostas e contratações (a outra parte precisa deles e eles podem servir de prova em disputas por até 5 anos) e os registros de acesso exigidos pelo Marco Civil da Internet.", "Without your name and contact, we keep records of requests, proposals and bookings (the other party needs them and they may serve as evidence in disputes for up to 5 years) and the access logs required by Brazil's Internet Civil Framework.")}</p>
            <p>{t("Solicitações abertas são canceladas. Reservas e contratações em andamento precisam ser canceladas ou concluídas antes.", "Open requests are cancelled. Reservations and bookings in progress must be cancelled or completed first.")}</p>
          </div>
          {me.role === "ADMIN" ? (
            <p className="mt-3 text-sm">{t("Contas de administrador não podem ser excluídas aqui.", "Admin accounts can't be deleted here.")}</p>
          ) : (
            <ActionForm action={deleteAccountAction} submit={t("Excluir minha conta", "Delete my account")} pendingLabel={t("Excluindo…", "Deleting…")} variant="outline" className="mt-4 space-y-4">
              <Field label={t("Sua senha", "Your password")} htmlFor="del-password"><Input id="del-password" name="password" type="password" autoComplete="current-password" required /></Field>
              <Field label={t("Digite EXCLUIR para confirmar", "Type EXCLUIR to confirm")} htmlFor="del-confirm"><Input id="del-confirm" name="confirm" autoComplete="off" required /></Field>
            </ActionForm>
          )}
        </Panel>

        <p className="text-sm text-ink-soft">
          {t("Outros pedidos (informação sobre compartilhamento, revisão de decisão automatizada, oposição a um tratamento):", "Other requests (information about sharing, review of an automated decision, objection to processing):")}{" "}
          {legal.privacyEmail ? <a className="font-semibold text-pitanga" href={`mailto:${legal.privacyEmail}`}>{legal.privacyEmail}</a> : t("canal do encarregado na política de privacidade", "the data protection officer's channel in the privacy policy")}
          {" · "}
          <Link href="/privacidade" className="font-semibold text-pitanga">{t("Política de privacidade", "Privacy policy")}</Link>
        </p>
      </div>
    </div>
  );
}
