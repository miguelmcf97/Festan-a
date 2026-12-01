import "server-only";
import { sql } from "drizzle-orm";
import { db } from "../db";

/**
 * Dados de demonstração (is_demo = true): contas e fornecedores fictícios do seed.
 * Antes de divulgar o site, um administrador REAL remove tudo em Administração → Visão geral.
 */

let cache: { at: number; value: boolean } | null = null;

/** Existe algum dado de demonstração? (cache de 5 min por instância; a remoção limpa o cache) */
export async function hasDemoData(): Promise<boolean> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.value;
  const [row] = await db.execute<{ v: boolean }>(
    sql`select (exists (select 1 from providers where is_demo) or exists (select 1 from users where is_demo)) as v`,
  );
  cache = { at: Date.now(), value: Boolean(row?.v) };
  return cache.value;
}

export type PurgeResult = Record<string, number>;

/**
 * Remove, numa única transação, todos os usuários e fornecedores de demonstração e o que depende
 * deles (solicitações, propostas, reservas, avaliações, eventos, conversas com a IA, fotos, agenda).
 * Dados de pessoas reais são mantidos: avaliações reais moderadas por um admin demo perdem só o
 * vínculo com o moderador; registros de auditoria feitos por contas demo ficam sem autor.
 */
export async function purgeDemoData(): Promise<PurgeResult> {
  const out: PurgeResult = {};
  await db.transaction(async (tx) => {
    const run = async (label: string, q: ReturnType<typeof sql>) => {
      const r = await tx.execute(q);
      out[label] = (out[label] ?? 0) + Number((r as unknown as { count?: number }).count ?? 0);
    };
    await tx.execute(sql`create temp table du on commit drop as select id from users where is_demo`);
    await tx.execute(sql`create temp table dp on commit drop as select id from providers where is_demo or owner_id in (select id from du)`);
    await tx.execute(sql`create temp table de on commit drop as select id from events where owner_id in (select id from du)`);
    await tx.execute(sql`create temp table dq on commit drop as
      select id from quote_requests where consumer_id in (select id from du) or provider_id in (select id from dp) or event_id in (select id from de)`);
    await tx.execute(sql`create temp table dbk on commit drop as
      select id from bookings where consumer_id in (select id from du) or provider_id in (select id from dp) or event_id in (select id from de)
        or proposal_id in (select id from proposals where quote_request_id in (select id from dq))`);

    await run("transacoes", sql`delete from transactions where booking_id in (select id from dbk)`);
    await run("avaliacoes", sql`delete from reviews where booking_id in (select id from dbk) or provider_id in (select id from dp) or author_id in (select id from du)`);
    await run("reclamacoes", sql`delete from complaints where booking_id in (select id from dbk) or provider_id in (select id from dp) or reporter_id in (select id from du)`);
    await run("reservas", sql`delete from bookings where id in (select id from dbk)`);
    await run("notificacoes", sql`delete from notifications n using dq where n.link like '%' || dq.id`);
    await run("solicitacoes", sql`delete from quote_requests where id in (select id from dq)`); // propostas e mensagens em cascata
    await run("mensagens", sql`delete from quote_messages where author_id in (select id from du)`);
    await run("conversas_ia", sql`delete from ai_conversations where user_id in (select id from du) or event_id in (select id from de)`);
    await run("eventos", sql`delete from events where id in (select id from de)`); // planejamentos em cascata
    await run("fornecedores", sql`delete from providers where id in (select id from dp)`); // serviços, fotos e agenda em cascata
    await tx.execute(sql`update reviews set moderated_by_id = null where moderated_by_id in (select id from du)`);
    await tx.execute(sql`update audit_logs set actor_id = null where actor_id in (select id from du)`);
    await run("usuarios", sql`delete from users where id in (select id from du)`); // sessões e notificações em cascata
    // locais digitados que ficaram sem nenhum fornecedor nem evento
    await run("locais_orfaos", sql`delete from locations l where not l.curated
      and not exists (select 1 from providers p where p.location_id = l.id) and not exists (select 1 from events e where e.location_id = l.id)`);
  });
  cache = { at: Date.now(), value: false };
  return out;
}
