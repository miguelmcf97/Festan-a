import "server-only";
import { and, count, eq, isNull, or } from "drizzle-orm";
import { db } from "../db";
import { aiConversations, aiMessages, platformSettings } from "../db/schema";

export const AI_LIMIT_KEY = "ai_message_limit";

/** Quantas mensagens cada cliente pode enviar à IA (contando todas as conversas). Padrão: 3. */
export async function getAiMessageLimit(): Promise<number> {
  const row = await db.query.platformSettings.findFirst({ where: eq(platformSettings.key, AI_LIMIT_KEY) });
  const v = (row?.value as { limit?: number } | undefined)?.limit;
  if (typeof v === "number" && v >= 0) return v;
  const env = Number(process.env.AI_MESSAGE_LIMIT);
  return Number.isFinite(env) && env >= 0 ? env : 3;
}

export type AiUsage = { used: number; limit: number | null; remaining: number | null };

/**
 * Uso da IA por quem pede. Administradores não têm limite (precisam testar).
 *
 * Regra do saldo (2º teste de usabilidade, 30/11/2026):
 * - Visitante: conta as mensagens das conversas que ele iniciou (origin_anon_key = chave do visitante).
 * - Ao entrar na conta, as conversas do visitante passam para o usuário, mas continuam com o saldo
 *   que tinham como visitante — o saldo NÃO é trocado pelo da conta.
 * - Conta: conta as mensagens das conversas iniciadas já logado (origin_anon_key vazio).
 * Passe `conversationId` para obter o saldo da conversa aberta (a de visitante ou a da conta).
 */
export async function getAiUsage(who: { userId: string | null; anonKey: string | null; role?: string | null; conversationId?: string | null }): Promise<AiUsage> {
  if (who.role === "ADMIN") return { used: 0, limit: null, remaining: null };
  let scope = null as ReturnType<typeof eq> | null;
  if (who.conversationId && (who.userId || who.anonKey)) {
    const conv = await db.query.aiConversations.findFirst({
      where: and(
        eq(aiConversations.id, who.conversationId),
        who.userId ? eq(aiConversations.userId, who.userId) : eq(aiConversations.anonymousKey, who.anonKey!),
      ),
      columns: { originAnonKey: true },
    });
    if (conv?.originAnonKey) scope = eq(aiConversations.originAnonKey, conv.originAnonKey);
  }
  if (!scope) {
    scope = who.userId
      ? and(eq(aiConversations.userId, who.userId), isNull(aiConversations.originAnonKey))!
      : who.anonKey
        ? or(eq(aiConversations.originAnonKey, who.anonKey), eq(aiConversations.anonymousKey, who.anonKey))!
        : null;
  }
  const [limit, used] = await Promise.all([
    getAiMessageLimit(),
    scope
      ? db
          .select({ n: count() })
          .from(aiMessages)
          .innerJoin(aiConversations, eq(aiConversations.id, aiMessages.conversationId))
          .where(and(scope, eq(aiMessages.role, "USER"), eq(aiMessages.countsTowardLimit, true)))
          .then((r) => r[0]?.n ?? 0)
      : Promise.resolve(0),
  ]);
  return { used, limit, remaining: Math.max(0, limit - used) };
}
