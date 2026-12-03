import type { Metadata } from "next";
import { and, desc, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import { PageTitle, Panel } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { PROMPT_VERSION } from "@/server/ai/prompts";
import { DEFAULT_MODEL, MODEL_PRICES } from "@/server/ai/engines";
import { aiKeySource } from "@/server/ai/key-source";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { aiConversations, aiMessages } from "@/server/db/schema";
import { getT } from "@/server/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Assistente de IA", "AI assistant") };
}

const usd = (micro: number, digits = 2) => `US$ ${(micro / 1_000_000).toFixed(digits)}`;
/** Câmbio de referência opcional (USD_BRL_RATE, ex.: 5.40) — só para dar a ordem de grandeza em reais. */
const BRL_RATE = Number(process.env.USD_BRL_RATE) || 0;
const brl = (micro: number) => (BRL_RATE ? ` ≈ R$ ${((micro / 1_000_000) * BRL_RATE).toFixed(2).replace(".", ",")}` : "");
const TZ = "America/Sao_Paulo";
// fuso fixo no SQL (literal, não parâmetro: o GROUP BY precisa da mesma expressão do SELECT)
const tz = sql.raw(`'${TZ}'`);

/**
 * Qualidade da assistente: uso, custo e as avaliações das pessoas ("ajudou" / "não ajudou").
 * As respostas mal avaliadas orientam a próxima PROMPT_VERSION (docs/PLANO_DE_TESTES.md §3).
 * Sem nome nem contato de quem conversou: só a pergunta, a resposta e o comentário.
 */
export default async function AdminIa() {
  await requireUser(["ADMIN"], "/admin/ia");
  const { lang, t } = await getT();
  const since = sql`now() - interval '30 days'`;

  const monthStart = sql`date_trunc('month', now() at time zone ${tz}) at time zone ${tz}`;
  const [[usage], [rated], byVersion, negatives, [month], daily, byModel] = await Promise.all([
    db
      .select({
        conversations: sql<number>`count(*)::int`,
        cost: sql<number>`coalesce(sum(${aiConversations.costMicroUsd}), 0)::int`,
        tokens: sql<number>`coalesce(sum(${aiConversations.inputTokens} + ${aiConversations.outputTokens}), 0)::int`,
      })
      .from(aiConversations)
      .where(gte(aiConversations.createdAt, since)),
    db
      .select({
        replies: sql<number>`count(*)::int`,
        good: sql<number>`count(*) filter (where ${aiMessages.feedback} = 1)::int`,
        bad: sql<number>`count(*) filter (where ${aiMessages.feedback} = -1)::int`,
      })
      .from(aiMessages)
      .where(and(eq(aiMessages.role, "ASSISTANT"), gte(aiMessages.createdAt, since))),
    db
      .select({
        version: sql<string>`coalesce(${aiMessages.promptVersion}, 'anterior')`,
        replies: sql<number>`count(*)::int`,
        good: sql<number>`count(*) filter (where ${aiMessages.feedback} = 1)::int`,
        bad: sql<number>`count(*) filter (where ${aiMessages.feedback} = -1)::int`,
      })
      .from(aiMessages)
      .where(eq(aiMessages.role, "ASSISTANT"))
      .groupBy(sql`1`)
      .orderBy(sql`1 desc`)
      .limit(6),
    db
      .select({ id: aiMessages.id, conv: aiMessages.conversationId, content: aiMessages.content, note: aiMessages.feedbackNote, at: aiMessages.createdAt, version: aiMessages.promptVersion })
      .from(aiMessages)
      .where(and(eq(aiMessages.role, "ASSISTANT"), eq(aiMessages.feedback, -1), isNotNull(aiMessages.feedbackAt)))
      .orderBy(desc(aiMessages.feedbackAt))
      .limit(30),
    db
      .select({
        conversations: sql<number>`count(*)::int`,
        cost: sql<number>`coalesce(sum(${aiConversations.costMicroUsd}), 0)::int`,
      })
      .from(aiConversations)
      .where(gte(aiConversations.createdAt, monthStart)),
    db
      .select({
        day: sql<string>`to_char(${aiConversations.createdAt} at time zone ${tz}, 'DD/MM')`,
        cost: sql<number>`coalesce(sum(${aiConversations.costMicroUsd}), 0)::int`,
        conversations: sql<number>`count(*)::int`,
      })
      .from(aiConversations)
      .where(gte(aiConversations.createdAt, sql`now() - interval '14 days'`))
      .groupBy(sql`1, date(${aiConversations.createdAt} at time zone ${tz})`)
      .orderBy(sql`date(${aiConversations.createdAt} at time zone ${tz})`),
    db
      .select({
        model: aiConversations.model,
        conversations: sql<number>`count(*)::int`,
        inTok: sql<number>`coalesce(sum(${aiConversations.inputTokens}), 0)::int`,
        outTok: sql<number>`coalesce(sum(${aiConversations.outputTokens}), 0)::int`,
        cost: sql<number>`coalesce(sum(${aiConversations.costMicroUsd}), 0)::int`,
      })
      .from(aiConversations)
      .where(gte(aiConversations.createdAt, since))
      .groupBy(aiConversations.model)
      .orderBy(sql`5 desc`),
  ]);

  // Projeção do mês: gasto até hoje ÷ dias corridos × dias do mês (estimativa)
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: TZ }));
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const projected = Math.round((month.cost / dayOfMonth) * daysInMonth);
  const perConversation = usage.conversations ? Math.round(usage.cost / usage.conversations) : 0;
  const maxDaily = Math.max(1, ...daily.map((d) => d.cost));
  const source = aiKeySource();
  const model = process.env.AI_MODEL || DEFAULT_MODEL;
  const price = MODEL_PRICES[model];
  const sourceInfo = {
    own: {
      tone: "bg-folha-soft",
      title: t("Chave própria da Anthropic", "Own Anthropic key"),
      text: t("O custo é cobrado pela Anthropic (console.anthropic.com → Billing) e não consome créditos da Netlify.", "Cost is billed by Anthropic (console.anthropic.com → Billing) and doesn't use Netlify credits."),
    },
    "netlify-gateway": {
      tone: "bg-maracuja-soft",
      title: t("AI Gateway da Netlify", "Netlify AI Gateway"),
      text: t("O custo sai dos créditos da Netlify, os mesmos que pagam os deploys (US$ 1 = 180 créditos). Para separar, defina ANTHROPIC_API_KEY com uma chave própria da Anthropic.", "Cost comes out of Netlify credits, the same ones that pay for deploys (US$ 1 = 180 credits). To separate them, set ANTHROPIC_API_KEY with your own Anthropic key."),
    },
    none: {
      tone: "bg-surface",
      title: t("Sem chave: modo demonstração", "No key: demo mode"),
      text: t("A assistente responde por regras, sem custo. Defina ANTHROPIC_API_KEY para usar o Claude.", "The assistant answers with rules, at no cost. Set ANTHROPIC_API_KEY to use Claude."),
    },
  }[source];

  // pergunta que gerou cada resposta mal avaliada: a última mensagem da pessoa antes dela
  const questions = await Promise.all(
    negatives.map((n) =>
      db.query.aiMessages.findFirst({
        where: and(eq(aiMessages.conversationId, n.conv), eq(aiMessages.role, "USER"), lt(aiMessages.createdAt, n.at)),
        orderBy: desc(aiMessages.createdAt),
        columns: { content: true },
      }),
    ),
  );

  const ratedTotal = rated.good + rated.bad;
  const pct = (g: number, b: number) => (g + b ? `${Math.round((g / (g + b)) * 100)}%` : "—");
  const stats: [string, string][] = [
    [t("Conversas (30 dias)", "Conversations (30 days)"), String(usage.conversations)],
    [t("Respostas da IA", "AI replies"), String(rated.replies)],
    [t("Custo estimado", "Estimated cost"), usd(usage.cost)],
    [t("Avaliadas", "Rated"), `${ratedTotal}`],
    [t("Ajudaram", "Helpful"), pct(rated.good, rated.bad)],
  ];

  return (
    <>
      <PageTitle
        title={t("Assistente de IA", "AI assistant")}
        subtitle={t(`Custos, uso e avaliações das respostas. Prompt em uso: ${PROMPT_VERSION}.`, `Costs, usage and answer ratings. Prompt in use: ${PROMPT_VERSION}.`)}
      />
      <Panel className={`mb-6 ${sourceInfo.tone}`}>
        <p className="text-sm text-ink-soft">{t("De onde vem a IA", "Where the AI comes from")}</p>
        <p className="mt-1 text-lg font-bold">{sourceInfo.title}</p>
        <p className="mt-1 text-sm">{sourceInfo.text}</p>
        <p className="mt-2 text-xs text-ink-soft">
          {t("Modelo", "Model")}: <span className="font-mono">{model}</span>
          {price && <> · {t(`US$ ${price.in} por milhão de tokens de entrada e US$ ${price.out} de saída`, `US$ ${price.in} per million input tokens and US$ ${price.out} output`)}</>}
        </p>
      </Panel>

      <h2 className="text-xl font-bold">{t("Custos", "Costs")}</h2>
      <p className="mt-1 text-sm text-ink-soft">{t("Estimativa calculada pelos tokens de cada conversa e a tabela de preços do modelo. O valor cobrado de fato aparece no painel da Anthropic (ou nos créditos da Netlify).", "Estimate from each conversation's tokens and the model's price table. The amount actually billed shows in the Anthropic console (or Netlify credits).")}</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([
          [t("Gasto no mês", "Spent this month"), usd(month.cost) + brl(month.cost), t(`${month.conversations} ${month.conversations === 1 ? "conversa" : "conversas"}`, `${month.conversations} ${month.conversations === 1 ? "conversation" : "conversations"}`)],
          [t("Projeção do mês", "Month projection"), usd(projected) + brl(projected), t(`no ritmo de ${dayOfMonth} ${dayOfMonth === 1 ? "dia" : "dias"}`, `at the pace of ${dayOfMonth} days`)],
          [t("Por conversa (30 dias)", "Per conversation (30 days)"), usd(perConversation, 4), t("média", "average")],
          [t("Tokens (30 dias)", "Tokens (30 days)"), usage.tokens.toLocaleString(lang === "en" ? "en-US" : "pt-BR"), t("entrada + saída", "input + output")],
        ] as [string, string, string][]).map(([label, value, hint]) => (
          <Panel key={label}>
            <p className="text-sm text-ink-soft">{label}</p>
            <p className="mt-1 text-xl font-bold">{value}</p>
            <p className="text-xs text-ink-soft">{hint}</p>
          </Panel>
        ))}
      </div>

      <Panel className="mt-4">
        <h3 className="font-semibold">{t("Custo por dia (últimos 14 dias)", "Cost per day (last 14 days)")}</h3>
        {daily.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">{t("Nenhuma conversa no período.", "No conversations in this period.")}</p>
        ) : (
          <ul className="mt-3 space-y-1.5 text-sm">
            {daily.map((d) => (
              <li key={d.day} className="grid grid-cols-[3.5rem_1fr_7rem] items-center gap-2">
                <span className="text-ink-soft">{d.day}</span>
                <span className="h-3 rounded-full bg-surface"><span className="block h-3 rounded-full bg-pitanga" style={{ width: `${Math.max(2, (d.cost / maxDaily) * 100)}%` }} /></span>
                <span className="text-right font-mono text-xs">{usd(d.cost, 3)} · {d.conversations}</span>
              </li>
            ))}
          </ul>
        )}
        {byModel.length > 0 && (
          <table className="mt-4 w-full text-sm">
            <thead><tr className="text-left text-ink-soft"><th className="py-1">{t("Modelo (30 dias)", "Model (30 days)")}</th><th>{t("Conversas", "Conversations")}</th><th>{t("Tokens entrada/saída", "Tokens in/out")}</th><th>{t("Custo", "Cost")}</th></tr></thead>
            <tbody>
              {byModel.map((m) => (
                <tr key={m.model} className="border-t border-line"><td className="py-1.5 font-mono text-xs">{m.model}</td><td>{m.conversations}</td><td>{m.inTok.toLocaleString("pt-BR")} / {m.outTok.toLocaleString("pt-BR")}</td><td>{usd(m.cost, 3)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-3 text-xs text-ink-soft">{t("Para gastar menos: reduza as mensagens por cliente em Administração → Indicadores.", "To spend less: lower messages per customer under Administration → Metrics.")}</p>
      </Panel>

      <h2 className="mt-8 text-xl font-bold">{t("Uso e qualidade", "Usage and quality")}</h2>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map(([label, value]) => (
          <Panel key={label}>
            <p className="text-sm text-ink-soft">{label}</p>
            <p className="mt-1 text-2xl font-bold">{value}</p>
          </Panel>
        ))}
      </div>

      <Panel className="mt-6">
        <h2 className="text-xl font-bold">{t("Por versão do prompt", "By prompt version")}</h2>
        <table className="mt-3 w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="py-1">{t("Versão", "Version")}</th><th>{t("Respostas", "Replies")}</th><th>👍</th><th>👎</th><th>{t("Ajudaram", "Helpful")}</th></tr></thead>
          <tbody>
            {byVersion.map((v) => (
              <tr key={v.version} className="border-t border-line"><td className="py-1.5 font-mono text-xs">{v.version}</td><td>{v.replies}</td><td>{v.good}</td><td>{v.bad}</td><td>{pct(v.good, v.bad)}</td></tr>
            ))}
          </tbody>
        </table>
      </Panel>

      <Panel className="mt-6">
        <h2 className="text-xl font-bold">{t("Respostas que não ajudaram", "Answers that didn't help")}</h2>
        <p className="mt-1 text-sm text-ink-soft">{t("Leia, encontre o padrão e ajuste o prompt (nova PROMPT_VERSION). Sem dados de quem conversou.", "Read them, find the pattern and adjust the prompt (new PROMPT_VERSION). No data about who chatted.")}</p>
        {negatives.length === 0 ? (
          <p className="mt-4 text-sm">{t("Nenhuma resposta mal avaliada até agora.", "No poorly rated answers so far.")}</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {negatives.map((n, i) => (
              <li key={n.id} className="rounded-xl border border-line p-3 text-sm">
                <p className="text-xs text-ink-soft">{formatDate(n.at, lang)} · {n.version ?? t("versão anterior", "earlier version")}</p>
                {questions[i]?.content && <p className="mt-2"><strong>{t("Pergunta:", "Question:")}</strong> {questions[i]!.content.slice(0, 400)}</p>}
                <p className="mt-2 whitespace-pre-line"><strong>{t("Resposta:", "Answer:")}</strong> {n.content.slice(0, 600)}{n.content.length > 600 ? "…" : ""}</p>
                {n.note && <p className="mt-2 rounded-lg bg-maracuja-soft p-2"><strong>{t("Comentário:", "Comment:")}</strong> {n.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
