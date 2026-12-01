import type { Metadata } from "next";
import Link from "next/link";
import { and, count, eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { CheckCircle2, CircleAlert, CircleDashed } from "lucide-react";
import { Flash } from "@/components/status";
import { Button, Input, PageTitle, Panel } from "@/components/ui";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { categories, locations, providers, users } from "@/server/db/schema";
import { getT } from "@/server/i18n";
import { purgeDemoAction } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Lançamento", "Launch") };
}
export const dynamic = "force-dynamic";

type Status = "ok" | "warn" | "todo";
type Check = { status: Status; title: string; detail: string; fix?: string };

/**
 * Prontidão para produção, conferida pelo próprio site (banco + variáveis da Netlify).
 * Nunca mostra valores de segredos: só se estão configurados.
 */
export default async function LaunchPage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const me = await requireUser(["ADMIN"]);
  const sp = await searchParams;
  const { t } = await getT();

  const q = async <T,>(f: () => Promise<T>, fallback: T) => {
    try {
      return await f();
    } catch {
      return fallback;
    }
  };
  const [schemaOk, [cats], [locs], [demoProv], [demoUsers], [realAdmins], [realApproved], [pending], meRow] = await Promise.all([
    q(async () => {
      const [r] = await db.execute<{ ok: boolean }>(
        sql`select (to_regclass('public.rate_limits') is not null and exists (select 1 from information_schema.columns where table_name = 'ai_conversations' and column_name = 'origin_anon_key')) as ok`,
      );
      return Boolean(r?.ok);
    }, false),
    db.select({ n: count() }).from(categories).where(eq(categories.active, true)),
    db.select({ n: count() }).from(locations).where(and(eq(locations.active, true), eq(locations.curated, true))),
    db.select({ n: count() }).from(providers).where(eq(providers.isDemo, true)),
    db.select({ n: count() }).from(users).where(eq(users.isDemo, true)),
    db.select({ n: count() }).from(users).where(and(eq(users.role, "ADMIN"), eq(users.isDemo, false), eq(users.status, "ACTIVE"))),
    db.select({ n: count() }).from(providers).where(and(eq(providers.isDemo, false), eq(providers.status, "APPROVED"))),
    db.select({ n: count() }).from(providers).where(and(eq(providers.isDemo, false), eq(providers.status, "PENDING_REVIEW"))),
    db.query.users.findFirst({ where: eq(users.id, me.id), columns: { isDemo: true } }),
  ]);
  const env = process.env.APP_ENV ?? "";
  const appUrl = process.env.APP_URL ?? "";
  const aiOn = (process.env.AI_PROVIDER ?? "anthropic") === "anthropic" && Boolean(process.env.ANTHROPIC_API_KEY);
  const hasDemo = demoProv.n + demoUsers.n > 0;
  const iAmDemo = Boolean(meRow?.isDemo);

  const checks: Check[] = [
    {
      status: schemaOk ? "ok" : "todo",
      title: t("Banco de dados atualizado", "Database up to date"),
      detail: schemaOk ? t("Conexão ok e todas as migrações aplicadas.", "Connection ok and all migrations applied.") : t("Faltam migrações recentes.", "Recent migrations are missing."),
      fix: schemaOk ? undefined : t("Refaça o deploy na Netlify: o build roda as migrações (npm run db:migrate).", "Redeploy on Netlify: the build runs the migrations (npm run db:migrate)."),
    },
    {
      status: cats.n > 0 && locs.n > 0 ? "ok" : "todo",
      title: t("Categorias e bairros de referência", "Reference categories and neighborhoods"),
      detail: t(`${cats.n} categorias ativas e ${locs.n} bairros/municípios de referência.`, `${cats.n} active categories and ${locs.n} reference neighborhoods/municipalities.`),
    },
    {
      status: realAdmins.n > 0 ? "ok" : "todo",
      title: t("Administrador real", "Real administrator"),
      detail: realAdmins.n > 0 ? t(`${realAdmins.n} conta(s) de administrador real.`, `${realAdmins.n} real administrator account(s).`) : t("Só existe o administrador de demonstração, com senha pública.", "Only the demo administrator exists, with a public password."),
      fix: realAdmins.n > 0 ? undefined : t("Crie sua conta pelo site (Criar conta), depois, como admin demo, abra Usuários e use “Tornar administrador” nela.", "Create your account on the site (Create account), then, as the demo admin, open Users and use “Make administrator” on it."),
    },
    {
      status: hasDemo ? "todo" : "ok",
      title: t("Dados de demonstração removidos", "Demo data removed"),
      detail: hasDemo
        ? t(`Ainda há ${demoProv.n} fornecedores e ${demoUsers.n} contas de demonstração (inclusive logins com senha pública).`, `There are still ${demoProv.n} demo vendors and ${demoUsers.n} demo accounts (including logins with a public password).`)
        : t("Nenhum fornecedor ou conta de demonstração. A faixa de demonstração não aparece mais.", "No demo vendors or accounts. The demo banner no longer shows."),
      fix: hasDemo ? t("Use o botão abaixo, entrando com o seu administrador real.", "Use the button below, signed in with your real administrator.") : undefined,
    },
    {
      status: env === "production" ? "ok" : "todo",
      title: t("Ambiente de produção (APP_ENV)", "Production environment (APP_ENV)"),
      detail: t(`Valor atual: ${env || "não definido"}.`, `Current value: ${env || "not set"}.`),
      fix: env === "production" ? undefined : t("Netlify → Project configuration → Environment variables: APP_ENV = production (contexto Production). Bloqueia o seed de demonstração e libera a indexação no Google.", "Netlify → Project configuration → Environment variables: APP_ENV = production (Production context). Blocks the demo seed and enables Google indexing."),
    },
    {
      status: appUrl.startsWith("https://") && !appUrl.includes("localhost") ? "ok" : "todo",
      title: t("Endereço oficial (APP_URL)", "Official address (APP_URL)"),
      detail: t(`Valor atual: ${appUrl || "não definido"}.`, `Current value: ${appUrl || "not set"}.`),
      fix: t("Defina APP_URL com o endereço que será divulgado (ex.: https://festan-a.netlify.app ou o domínio próprio). Usado no sitemap e nos links.", "Set APP_URL to the address you will publicize (e.g. https://festan-a.netlify.app or your own domain). Used in the sitemap and links."),
    },
    {
      status: aiOn ? "ok" : "todo",
      title: t("IA real configurada", "Real AI configured"),
      detail: aiOn ? t("Chave da Anthropic configurada (o valor não é exibido).", "Anthropic key configured (the value is not shown).") : t("Sem ANTHROPIC_API_KEY: a IA responde em modo demonstração (regras simples).", "No ANTHROPIC_API_KEY: the AI answers in demo mode (simple rules)."),
      fix: aiOn ? undefined : t("Netlify → Environment variables: ANTHROPIC_API_KEY (marcar como secreta).", "Netlify → Environment variables: ANTHROPIC_API_KEY (mark as secret)."),
    },
    {
      status: process.env.CRON_SECRET ? "ok" : "warn",
      title: t("Lembretes de prazo agendados (opcional)", "Scheduled deadline reminders (optional)"),
      detail: process.env.CRON_SECRET ? t("CRON_SECRET configurado.", "CRON_SECRET configured.") : t("Sem agendador: os lembretes saem quando alguém usa o site (suficiente no início).", "No scheduler: reminders go out when someone uses the site (enough at first)."),
    },
    {
      status: realApproved.n > 0 ? "ok" : "warn",
      title: t("Fornecedores reais no catálogo", "Real vendors in the catalog"),
      detail: t(`${realApproved.n} aprovado(s) · ${pending.n} aguardando aprovação.`, `${realApproved.n} approved · ${pending.n} awaiting approval.`),
      fix: pending.n ? t("Aprove em Fornecedores → Aprovar.", "Approve under Vendors → Approve.") : undefined,
    },
    {
      status: "warn",
      title: t("Termos de uso e política de privacidade", "Terms of use and privacy policy"),
      detail: t("Os textos atuais são minutas. Revisão jurídica (LGPD) antes de divulgar amplamente.", "The current texts are drafts. Legal review (LGPD) before broad promotion."),
    },
    {
      status: "warn",
      title: t("Recuperação de senha e confirmação de e-mail", "Password recovery and email confirmation"),
      detail: t("Ainda não existem: quem esquecer a senha precisa falar com o suporte. Está no roadmap (envio de e-mail).", "Not available yet: anyone who forgets their password must contact support. It is on the roadmap (email sending)."),
    },
  ];
  const icon = (s: Status) =>
    s === "ok" ? <CheckCircle2 className="size-5 text-folha" aria-label={t("ok", "ok")} /> : s === "warn" ? <CircleDashed className="size-5 text-[#8a5a00]" aria-label={t("atenção", "attention")} /> : <CircleAlert className="size-5 text-pitanga" aria-label={t("pendente", "pending")} />;
  const pendingCount = checks.filter((c) => c.status === "todo").length;

  return (
    <>
      <PageTitle
        title={t("Prontidão para lançamento", "Launch readiness")}
        subtitle={
          pendingCount
            ? t(`${pendingCount} item(ns) pendente(s) antes de divulgar o site.`, `${pendingCount} pending item(s) before promoting the site.`)
            : t("Tudo pronto para divulgar o site.", "Everything is ready to promote the site.")
        }
      />
      <Flash ok={sp.ok} erro={sp.erro} />
      <Panel>
        <ul className="divide-y divide-line">
          {checks.map((c) => (
            <li key={c.title} className="flex gap-3 py-3">
              <span className="mt-0.5">{icon(c.status)}</span>
              <div>
                <p className="font-semibold">{c.title}</p>
                <p className="text-sm text-ink-soft">{c.detail}</p>
                {c.fix && <p className="mt-1 text-sm">{c.fix}</p>}
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      {hasDemo && (
        <Panel className="mt-6">
          <h2 className="text-xl font-bold">{t("Remover dados de demonstração", "Remove demo data")}</h2>
          <p className="mt-1 text-sm text-ink-soft">
            {t(
              "Apaga todos os fornecedores e contas marcados como demonstração (inclusive cliente@, fornecedor@ e admin@planfest.demo) e tudo o que depende deles: pedidos, propostas, reservas, avaliações, eventos e conversas. Dados de pessoas reais são mantidos. Não dá para desfazer.",
              "Deletes all vendors and accounts flagged as demo (including cliente@, fornecedor@ and admin@planfest.demo) and everything that depends on them: requests, proposals, reservations, reviews, events and conversations. Real people's data is kept. This cannot be undone.",
            )}
          </p>
          {iAmDemo ? (
            <p className="mt-3 rounded-xl bg-maracuja-soft p-3 text-sm text-[#6b4800]">
              {t("Você está usando o administrador de demonstração. Primeiro torne a sua conta real administradora (Usuários e reclamações), entre com ela e volte aqui.", "You are using the demo administrator. First make your real account an administrator (Users and complaints), sign in with it and come back here.")}{" "}
              <Link href="/admin/usuarios" className="font-semibold underline">{t("Ir para Usuários", "Go to Users")}</Link>
            </p>
          ) : (
            <form action={purgeDemoAction} className="mt-3 flex flex-wrap items-end gap-2">
              <div>
                <label htmlFor="confirm" className="text-xs font-semibold">{t("Digite REMOVER para confirmar", "Type REMOVER to confirm")}</label>
                <Input id="confirm" name="confirm" autoComplete="off" required pattern="[Rr][Ee][Mm][Oo][Vv][Ee][Rr]" />
              </div>
              <Button variant="dark">{t("Remover dados de demonstração", "Remove demo data")}</Button>
            </form>
          )}
        </Panel>
      )}
    </>
  );
}
