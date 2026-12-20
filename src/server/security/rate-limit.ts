import "server-only";
import { lt, sql } from "drizzle-orm";
import { db } from "../db";
import { rateLimits } from "../db/schema";

/**
 * Limite de tentativas por janela fixa, guardado no Postgres (tabela rate_limits).
 * Uma única instrução atômica (INSERT … ON CONFLICT) conta a tentativa e devolve o total da janela,
 * então funciona com várias instâncias (Netlify) e com a VPS.
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<{ ok: boolean; retryAfterSec: number }> {
  const k = key.slice(0, 200);
  const [row] = await db
    .insert(rateLimits)
    .values({ key: k, count: 1, resetAt: sql`now() + ${`${windowMs} milliseconds`}::interval` })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.resetAt} <= now() then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${rateLimits.resetAt} <= now() then now() + ${`${windowMs} milliseconds`}::interval else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ count: rateLimits.count, resetAt: rateLimits.resetAt });
  // limpeza ocasional das janelas vencidas
  if (Math.random() < 0.01) await db.delete(rateLimits).where(lt(rateLimits.resetAt, sql`now() - interval '1 day'`)).catch(() => {});
  if (row.count > limit) return { ok: false, retryAfterSec: Math.max(1, Math.ceil((row.resetAt.getTime() - Date.now()) / 1000)) };
  return { ok: true, retryAfterSec: 0 };
}

export const LIMITS = {
  login: { limit: 8, windowMs: 15 * 60_000 }, // por IP + e-mail
  loginAccount: { limit: 15, windowMs: 15 * 60_000 }, // por e-mail, de qualquer IP (contra força bruta distribuída)
  loginIp: { limit: 40, windowMs: 15 * 60_000 }, // por IP, qualquer conta
  signup: { limit: 5, windowMs: 60 * 60_000 },
  mediaUpload: { limit: 30, windowMs: 60 * 60_000 },
  aiChat: { limit: 30, windowMs: 60 * 60_000 }, // mensagens/hora por usuário ou visitante
  quoteRequest: { limit: 20, windowMs: 24 * 60 * 60_000 },
  codeSendGap: { limit: 1, windowMs: 60_000 }, // um código por minuto por conta
  codeSend: { limit: 6, windowMs: 60 * 60_000 }, // códigos por hora por conta
  codeCheckIp: { limit: 30, windowMs: 15 * 60_000 }, // tentativas de código por IP
  resetEmail: { limit: 3, windowMs: 60 * 60_000 }, // pedidos de redefinição por e-mail
  resetIp: { limit: 10, windowMs: 60 * 60_000 }, // pedidos de redefinição por IP
  accountDelete: { limit: 5, windowMs: 60 * 60_000 },
  cepLookup: { limit: 60, windowMs: 15 * 60_000 }, // consultas de CEP por IP
  adminMessage: { limit: 60, windowMs: 60 * 60_000 }, // mensagens admin ↔ fornecedor por pessoa
  siteWrite: { limit: 200, windowMs: 60 * 60_000 }, // alterações na página do evento por anfitrião
  guestRsvp: { limit: 20, windowMs: 60 * 60_000 }, // respostas de convite por IP
  guestGift: { limit: 20, windowMs: 60 * 60_000 }, // presentes informados por IP
} as const;
