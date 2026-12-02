import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { aiConversations, aiMessages, eventPlans, events } from "../db/schema";
import { latestPlan } from "../services/planning";
import { costMicroUsd, getEngine, type ChatTurn, type EngineEvents, type EngineResult } from "./engines";
import { getActiveCategories, getActiveLocations } from "../services/catalog-cache";
import { PROMPT_VERSION, plannerSystemPrompt } from "./prompts";
import { ensurePlan, eventSnapshot, type UiPayload } from "./tools";
import { extractEventInfo } from "./extract";
import { amountsInText, finalizeLastReply, stripUnbackedAmounts } from "./reply-guard";
import { describeKnown, findLocationInText, listJoin, RulesEngine } from "./rules-engine";
import type { AiUsage } from "../services/ai-usage";
import { makeT, type Lang } from "@/lib/i18n";
import { weekdayMismatch } from "@/lib/weekday";

const HISTORY_TURNS = 12; // controla custo: o estado do evento vai estruturado no system prompt

export type ChatOutput = {
  conversationId: string;
  eventId: string;
  reply: string;
  /** id da resposta salva (para a pessoa avaliar "ajudou / não ajudou") */
  messageId: string;
  engine: string;
  ui: UiPayload;
  event: Awaited<ReturnType<typeof eventSnapshot>>;
  plan: Awaited<ReturnType<typeof serializePlan>>;
  timings?: Record<string, number>;
  usage?: AiUsage;
};

export async function chat(input: {
  message: string;
  conversationId?: string | null;
  userId: string | null;
  anonKey: string | null;
  events?: EngineEvents;
  lang?: Lang;
  usage?: AiUsage; // uso ANTES desta mensagem (a rota já conferiu que há saldo)
}): Promise<ChatOutput> {
  const tStart = Date.now();
  const lang = input.lang ?? "pt";
  const t = makeT(lang);
  const engine = await getEngine();
  const owner = input.userId ? { userId: input.userId } : { anonKey: input.anonKey };
  // Última mensagem que a pessoa pode enviar: a resposta não pode depender de outra mensagem
  const lastMessage = input.usage?.remaining != null && input.usage.remaining <= 1;

  // Carrega a conversa apenas se pertencer a quem pede (usuário ou chave anônima)
  let conv = input.conversationId
    ? await db.query.aiConversations.findFirst({
        where: and(
          eq(aiConversations.id, input.conversationId),
          input.userId ? eq(aiConversations.userId, input.userId) : eq(aiConversations.anonymousKey, input.anonKey ?? "__none__"),
        ),
      })
    : null;

  if (!conv) {
    const [ev] = await db
      .insert(events)
      .values({ title: t("Novo evento", "New event"), ownerId: input.userId, anonymousKey: input.userId ? null : input.anonKey })
      .returning();
    [conv] = await db
      .insert(aiConversations)
      .values({
        userId: owner.userId ?? null,
        anonymousKey: owner.userId ? null : (input.anonKey ?? null),
        originAnonKey: owner.userId ? null : (input.anonKey ?? null),
        eventId: ev.id,
        provider: engine.id,
        model: engine.model,
        promptVersion: PROMPT_VERSION,
      })
      .returning();
  }
  const eventId = conv.eventId!;
  const convId = conv.id;

  // Consultas independentes em paralelo (cada ida ao banco pode custar ~100 ms entre regiões).
  // O histórico é lido ANTES de gravar a mensagem nova (antes rodavam juntos e a mensagem atual
  // às vezes entrava duplicada no histórico).
  const [historyRows, cats, snapshot, planBefore] = await Promise.all([
    db
      .select({ role: aiMessages.role, content: aiMessages.content })
      .from(aiMessages)
      .where(eq(aiMessages.conversationId, convId))
      .orderBy(desc(aiMessages.createdAt))
      .limit(HISTORY_TURNS),
    getActiveCategories(),
    eventSnapshot(eventId),
    latestPlan(eventId),
  ]);
  const [userMsg] = await db.insert(aiMessages).values({ conversationId: convId, role: "USER", content: input.message }).returning({ id: aiMessages.id });
  const notCounted = () => db.update(aiMessages).set({ countsTowardLimit: false }).where(eq(aiMessages.id, userMsg.id));

  try {
    const history: ChatTurn[] = historyRows
      .reverse()
      .filter((m) => m.role !== "TOOL")
      .map((m) => ({ role: m.role === "USER" ? "user" : "assistant", content: m.content }));
    // a API exige que o histórico comece com o usuário
    while (history.length && history[0].role !== "user") history.shift();

    const system = plannerSystemPrompt({
      today: new Date().toISOString().slice(0, 10),
      categoriesCatalog: cats.map((c) => `${c.slug} — ${c.name} (${c.group})`).join("\n"),
      eventState: JSON.stringify(snapshot, null, 1),
      planState: planStateFrom(planBefore),
      lang,
      messagesLeft: input.usage?.remaining == null ? null : Math.max(0, input.usage.remaining - 1),
    });
    const tPrep = Date.now();

    const ctx = { eventId, lang, lastMessage };
    const ui: UiPayload = {};
    // Envia o planejamento para a tela assim que as ferramentas terminam (o texto final ainda leva alguns
    // segundos). Antes, o painel lateral só mudava no fim — 15 a 20 s sem nenhum sinal.
    const pushPlan = async () => {
      try {
        const [plan, event] = await Promise.all([serializePlan(eventId), eventSnapshot(eventId)]);
        if (plan) input.events?.onPlan?.({ plan, event });
      } catch {
        /* só antecipa a tela; o resultado final chega no "done" */
      }
    };
    const events: EngineEvents | undefined = input.events
      ? { ...input.events, onStatus: (code) => { input.events!.onStatus?.(code); if (code === "writing") void pushPlan(); } }
      : undefined;
    let result: EngineResult;
    let engineOk = false;
    try {
      result = await engine.run({ system, history, userMessage: input.message, ctx, ui, events });
      engineOk = true;
    } catch (e) {
      console.error("[ai] falha no motor", engine.id, (e as Error).message);
      input.events?.onReset?.();
      result = { text: "", inputTokens: 0, outputTokens: 0, toolCalls: [] };
    }
    const tEngine = Date.now();

    // ── Rede de segurança (teste de usabilidade 28/11, itens 1 e 4) ──
    // Se a IA não registrou nada do que foi dito, aplicamos a extração por regras (mesmas ferramentas,
    // mesmo catálogo). E, com tipo + bairro + convidados conhecidos, sempre há um planejamento.
    const ex = extractEventInfo(input.message);
    let reply = result.text.trim();
    let fallback = false;
    if (engine.id !== "demo-rules") {
      const changedByAi = await eventChanged(eventId, snapshot, planBefore?.version ?? 0);
      if (!changedByAi && (await messageHasEventData(input.message, ex))) {
        try {
          const fb = await new RulesEngine().run({ system, history, userMessage: input.message, ctx, ui, events });
          result.toolCalls.push(...fb.toolCalls);
          reply = fb.text;
          fallback = true;
          engineOk = true;
          console.warn(JSON.stringify({ tag: "ai.fallback", reason: result.incomplete ? "incomplete" : "no_change", conv: convId }));
        } catch (e) {
          console.error("[ai] falha no modo de regras", (e as Error).message);
        }
      }
      if (engineOk) {
        const ensured = await ensurePlan(ctx, ui, { desired: ex.serviceKeywords, removed: ex.removeKeywords });
        if (ensured) {
          result.toolCalls.push(ensured);
          if (!fallback) reply = "";
        }
      }
    }

    // Valores em reais no texto do modelo só se vierem do servidor (plano, fornecedores) ou da pessoa
    if (reply && engine.id !== "demo-rules" && !fallback) {
      const allowed = await allowedAmounts(eventId, ui, [input.message, ...history.filter((h) => h.role === "user").map((h) => h.content)]);
      const g = stripUnbackedAmounts(reply, allowed);
      if (g.removed.length) console.warn(JSON.stringify({ tag: "ai.amount_guard", conv: convId, removed: g.removed }));
      reply = g.text;
    }

    const changed = await eventChanged(eventId, snapshot, planBefore?.version ?? 0);
    if (!reply && changed) reply = await composeReply(eventId, ui, lang, lastMessage);
    let counted = engineOk;
    if (!reply) {
      // Nada mudou e não houve resposta: é uma falha, não conta no limite e não dizemos que "atualizamos".
      counted = false;
      reply = engineOk
        ? t(
            "Não consegui entender os dados da festa nessa mensagem. Pode me contar o tipo de festa, o bairro, quantas pessoas, a data e quanto quer gastar? Esta mensagem não foi descontada.",
            "I could not understand the party details in that message. Could you tell me the type of party, the neighborhood, how many people, the date and how much you want to spend? This message was not counted.",
          )
        : t(
            "Tive um problema técnico para processar sua mensagem agora. Pode tentar de novo em instantes? Seu planejamento continua salvo e esta mensagem não foi descontada.",
            "I ran into a technical problem processing your message. Could you try again in a moment? Your plan is still saved and this message was not counted.",
          );
    }

    const eventOut = await eventSnapshot(eventId);
    // Item 15: dia da semana citado que não bate com a data
    const wd = weekdayMismatch(input.message, eventOut.data, lang);
    if (wd && !reply.includes(wd)) reply = `${reply}\n\n⚠️ ${wd}`;
    // Item 3: na última mensagem, nada de perguntas ou ofertas que dependam de outra mensagem
    if (lastMessage && counted) reply = finalizeLastReply(reply, lang);
    if (!counted) await notCounted();

    const cost = costMicroUsd(engine.model, result.inputTokens, result.outputTokens);
    const assistantId = randomUUID();
    const [, , planOut] = await Promise.all([
      db.insert(aiMessages).values([
        ...result.toolCalls.map((tc) => ({
          conversationId: convId,
          role: "TOOL" as const,
          toolName: tc.name,
          content: JSON.stringify(tc.input).slice(0, 4000),
          payload: tc.result as never,
        })),
        {
          id: assistantId,
          conversationId: convId,
          role: "ASSISTANT" as const,
          promptVersion: PROMPT_VERSION,
          content: reply,
          payload: ui as never,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
        },
      ]),
      db
        .update(aiConversations)
        .set({
          inputTokens: sql`${aiConversations.inputTokens} + ${result.inputTokens}`,
          outputTokens: sql`${aiConversations.outputTokens} + ${result.outputTokens}`,
          costMicroUsd: sql`${aiConversations.costMicroUsd} + ${cost}`,
        })
        .where(eq(aiConversations.id, convId)),
      serializePlan(eventId),
    ]);

    const timings = {
      totalMs: Date.now() - tStart,
      prepMs: tPrep - tStart,
      engineMs: tEngine - tPrep,
      saveMs: Date.now() - tEngine,
      ...(result.timings ?? {}),
    };
    console.info(JSON.stringify({ tag: "ai.timing", engine: engine.id, model: engine.model, prompt: PROMPT_VERSION, conv: convId, fallback, counted, ...timings }));

    return {
      conversationId: convId,
      eventId,
      reply,
      messageId: assistantId,
      engine: engine.id,
      ui,
      event: eventOut,
      plan: planOut,
      timings,
      usage: input.usage
        ? input.usage.limit == null
          ? input.usage
          : { limit: input.usage.limit, used: input.usage.used + (counted ? 1 : 0), remaining: Math.max(0, (input.usage.remaining ?? 0) - (counted ? 1 : 0)) }
        : undefined,
    };
  } catch (e) {
    // Qualquer erro depois de gravar a mensagem: ela não conta no limite
    await notCounted().catch(() => {});
    throw e;
  }
}

function planStateFrom(p: Awaited<ReturnType<typeof latestPlan>>): string {
  if (!p) return "Nenhum planejamento gerado ainda.";
  return `Versão ${p.version}: ${p.summary}\nItens: ${p.items.map((i) => `${i.category.slug} (${i.priority})`).join(", ")}`;
}

/** Valores (centavos) que a IA pode citar: orçamento, números do planejamento, preços dos fornecedores e o que a pessoa escreveu. */
async function allowedAmounts(eventId: string, ui: UiPayload, userTexts: string[]): Promise<number[]> {
  const [snap, plan] = await Promise.all([eventSnapshot(eventId), latestPlan(eventId)]);
  const out: number[] = [];
  if (snap.orcamento_total_reais) out.push(Math.round(snap.orcamento_total_reais * 100));
  if (plan) {
    const items = plan.items;
    const sum = (f: (i: (typeof items)[number]) => number) => items.reduce((a, i) => a + f(i), 0);
    out.push(sum((i) => i.estMin), sum((i) => i.estMax), sum((i) => i.allocated));
    if (snap.orcamento_total_reais) out.push(Math.round(snap.orcamento_total_reais * 100) - sum((i) => i.allocated)); // reserva
    for (const i of plan.items) out.push(i.estMin, i.estMax, i.allocated);
  }
  if (ui.plan) out.push(ui.plan.totalEstMin, ui.plan.totalEstMax, ui.plan.reserve, ...(ui.plan.budget ? [ui.plan.budget] : []));
  for (const r of ui.recommendations ?? []) for (const p of r.providers) out.push(...[p.priceMin, p.priceMax].filter((x): x is number => x != null));
  for (const txt of userTexts) out.push(...amountsInText(txt));
  return out.filter((x) => x > 0);
}

/** Algo do evento ou do planejamento mudou desde o início da mensagem? */
async function eventChanged(eventId: string, before: Awaited<ReturnType<typeof eventSnapshot>>, planVersionBefore: number) {
  const [now, plan] = await Promise.all([
    eventSnapshot(eventId),
    db.select({ v: eventPlans.version }).from(eventPlans).where(eq(eventPlans.eventId, eventId)).orderBy(desc(eventPlans.version)).limit(1),
  ]);
  const key = (s: typeof before) => JSON.stringify({ ...s, preferencias: null, faltando: null });
  return key(now) !== key(before) || (plan[0]?.v ?? 0) !== planVersionBefore;
}

/** A mensagem traz algum dado da festa que dá para registrar sem o modelo? */
async function messageHasEventData(message: string, ex: ReturnType<typeof extractEventInfo>) {
  if (ex.type || ex.guests || ex.budgetCents || ex.date || ex.locationHint || ex.serviceKeywords.length || ex.removeKeywords.length) return true;
  return Boolean(findLocationInText(message, await getActiveLocations()));
}

/** Resposta montada pelo servidor quando a IA alterou o evento mas não escreveu o texto final. */
async function composeReply(eventId: string, ui: UiPayload, lang: Lang, last: boolean): Promise<string> {
  const t = makeT(lang);
  const [snap, plan] = await Promise.all([eventSnapshot(eventId), latestPlan(eventId)]);
  const known = describeKnown(snap, lang);
  const parts: string[] = [];
  if (plan) {
    parts.push(t(`Montei um planejamento para ${known}. Os valores são estimativas de referência, não orçamentos de fornecedores.`, `I built a plan for ${known}. Amounts are reference estimates, not vendor quotes.`));
    if (plan.warnings[0]) parts.push(`⚠️ ${plan.warnings[0]}`);
    const found = (ui.recommendations ?? []).filter((r) => r.providers.length).map((r) => r.categoryName);
    if (found.length) parts.push(t(`Encontrei fornecedores cadastrados para: ${found.join(", ")}.`, `I found registered vendors for: ${found.join(", ")}.`));
    parts.push(t('Revise os cards e toque em "Solicitar orçamento" nos que te interessarem.', 'Review the cards and tap "Request a quote" on the ones you like.'));
  } else {
    parts.push(known ? t(`Anotei: ${known}.`, `Noted: ${known}.`) : t("Anotei os dados da festa.", "I noted the party details."));
    const missing = [snap.tipo === "OUTRO" && t("o tipo de festa", "the type of party"), !snap.local_reconhecido && t("o bairro", "the neighborhood"), !snap.convidados && t("o número de convidados", "the guest count")].filter((x): x is string => Boolean(x));
    if (missing.length && !last) parts.push(t(`Para montar o planejamento, me conta ${listJoin(missing, t)}.`, `To build the plan, tell me ${listJoin(missing, t)}.`));
  }
  return parts.join("\n\n");
}

export async function serializePlan(eventId: string) {
  const p = await latestPlan(eventId);
  if (!p) return null;
  return {
    version: p.version,
    summary: p.summary,
    savingsTips: p.savingsTips,
    warnings: p.warnings,
    items: p.items.map((i) => ({
      id: i.id,
      slug: i.category.slug,
      name: i.category.name,
      icon: i.category.icon,
      priority: i.priority,
      estMin: i.estMin,
      estMax: i.estMax,
      allocated: i.allocated,
      rationale: i.rationale,
      included: i.included,
    })),
  };
}

/** Carrega uma conversa existente para reabrir o chat. */
export async function loadConversation(conversationId: string, userId: string | null, anonKey: string | null) {
  const conv = await db.query.aiConversations.findFirst({
    where: and(
      eq(aiConversations.id, conversationId),
      userId ? eq(aiConversations.userId, userId) : eq(aiConversations.anonymousKey, anonKey ?? "__none__"),
    ),
    with: { messages: { orderBy: (m, { asc }) => [asc(m.createdAt)] } },
  });
  if (!conv || !conv.eventId) return null;
  return {
    conversationId: conv.id,
    eventId: conv.eventId,
    messages: conv.messages
      .filter((m) => m.role !== "TOOL")
      .map((m) => ({ id: m.id, role: m.role === "USER" ? ("user" as const) : ("assistant" as const), content: m.content, ui: (m.payload ?? null) as UiPayload | null, feedback: m.feedback ?? null })),
    event: await eventSnapshot(conv.eventId),
    plan: await serializePlan(conv.eventId),
  };
}

/** Ao fazer login/cadastro, transfere eventos e conversas anônimas para o usuário. */
export async function claimAnonymous(userId: string, anonKey: string | null) {
  if (!anonKey) return;
  await db.update(events).set({ ownerId: userId, anonymousKey: null }).where(and(eq(events.anonymousKey, anonKey), isNull(events.ownerId)));
  await db.update(aiConversations).set({ userId, anonymousKey: null }).where(and(eq(aiConversations.anonymousKey, anonKey), isNull(aiConversations.userId)));
}
