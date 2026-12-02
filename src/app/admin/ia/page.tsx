import type { Metadata } from "next";
import { and, desc, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import { PageTitle, Panel } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { PROMPT_VERSION } from "@/server/ai/prompts";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { aiConversations, aiMessages } from "@/server/db/schema";
import { getT } from "@/server/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Assistente de IA", "AI assistant") };
}

const usd = (micro: number) => `US$ ${(micro / 1_000_000).toFixed(2)}`;

/**
 * Qualidade da assistente: uso, custo e as avaliações das pessoas ("ajudou" / "não ajudou").
 * As respostas mal avaliadas orientam a próxima PROMPT_VERSION (docs/PLANO_DE_TESTES.md §3).
 * Sem nome nem contato de quem conversou: só a pergunta, a resposta e o comentário.
 */
export default async function AdminIa() {
  await requireUser(["ADMIN"], "/admin/ia");
  const { lang, t } = await getT();
  const since = sql`now() - interval '30 days'`;

  const [[usage], [rated], byVersion, negatives] = await Promise.all([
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
  ]);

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
        subtitle={t(`Uso, custo e avaliações das respostas. Prompt em uso: ${PROMPT_VERSION}.`, `Usage, cost and answer ratings. Prompt in use: ${PROMPT_VERSION}.`)}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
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
