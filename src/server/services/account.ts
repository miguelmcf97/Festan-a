import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull, lt, notExists, or, sql } from "drizzle-orm";
import { hashPassword } from "../auth";
import { db } from "../db";
import {
  aiConversations,
  auditLogs,
  availability,
  bookings,
  complaints,
  emailTokens,
  events,
  notifications,
  platformSettings,
  providerMedia,
  proposals,
  providers,
  quoteRequests,
  reviews,
  sessions,
  users,
} from "../db/schema";
import { eventSites, providerAdminMessages, providerCoverage } from "../db/schema";
import { cancelQuote, providerSetStatus } from "./quotes";

/**
 * Direitos do titular (LGPD art. 18) feitos pela própria pessoa em "Minha conta":
 * exportar os dados (acesso e portabilidade) e excluir a conta (anonimização).
 * Prazos de guarda em docs/REGRAS_DE_NEGOCIO.md §Privacidade e na política de privacidade.
 */

/** Prazo para apagar planejamentos de visitantes que nunca entraram numa conta. */
export const ANON_RETENTION_DAYS = 90;
/** Marco Civil da Internet, art. 15: registros de acesso guardados por 6 meses. Guardamos 12 meses e depois apagamos o IP. */
export const ACCESS_LOG_RETENTION_DAYS = 365;
/** Páginas de evento (convidados, respostas, fotos e presentes informados): 12 meses após a festa. */
export const EVENT_SITE_RETENTION_DAYS = 365;

const OPEN: ("NEW" | "IN_REVIEW" | "AWAITING_INFO" | "QUOTED")[] = ["NEW", "IN_REVIEW", "AWAITING_INFO", "QUOTED"];
const ACTIVE_BOOKING: ("PENDING_CONFIRMATION" | "CONFIRMED")[] = ["PENDING_CONFIRMATION", "CONFIRMED"];

/** Tudo o que a plataforma guarda sobre a pessoa, em JSON legível. Nunca inclui hash de senha nem bytes de arquivos. */
export async function exportUserData(userId: string) {
  const user = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { passwordHash: false } });
  if (!user) return null;
  const [evs, convs, quotes, myReviews, myComplaints, notifs, provider, logs] = await Promise.all([
    db.query.events.findMany({ where: eq(events.ownerId, userId), with: { location: { columns: { name: true, city: true } }, plans: { with: { items: true } } } }),
    db.query.aiConversations.findMany({
      where: eq(aiConversations.userId, userId),
      columns: { id: true, createdAt: true, eventId: true },
      with: { messages: { columns: { role: true, content: true, createdAt: true, feedback: true, feedbackNote: true } } },
    }),
    db.query.quoteRequests.findMany({
      where: eq(quoteRequests.consumerId, userId),
      with: { provider: { columns: { tradeName: true } }, messages: { columns: { kind: true, body: true, createdAt: true, authorId: true } }, proposals: true },
    }),
    db.query.reviews.findMany({ where: eq(reviews.authorId, userId) }),
    db.query.complaints.findMany({ where: eq(complaints.reporterId, userId) }),
    db.query.notifications.findMany({ where: eq(notifications.userId, userId) }),
    db.query.providers.findFirst({
      where: eq(providers.ownerId, userId),
      with: {
        location: { columns: { name: true, city: true } },
        categories: { with: { category: { columns: { name: true } } } },
        services: true,
        media: { columns: { id: true, kind: true, contentType: true, size: true, fileName: true, caption: true, createdAt: true } },
        unavailable: true,
        coverage: { columns: { city: true, uf: true } },
        adminMessages: { columns: { body: true, fromAdmin: true, createdAt: true } },
      },
    }),
    db.select({ action: auditLogs.action, ip: auditLogs.ip, createdAt: auditLogs.createdAt }).from(auditLogs).where(eq(auditLogs.actorId, userId)),
  ]);
  const providerQuotes = provider
    ? await db.query.quoteRequests.findMany({ where: eq(quoteRequests.providerId, provider.id), with: { messages: { columns: { kind: true, body: true, createdAt: true, authorId: true } }, proposals: true } })
    : [];
  // Páginas de evento (sem os bytes das fotos): conteúdo, convidados, respostas e presentes informados
  const sites = await db.query.eventSites.findMany({
    where: eq(eventSites.ownerId, userId),
    with: {
      guests: { columns: { token: false } },
      gifts: true,
      contributions: { with: { receipt: { columns: { id: true, contentType: true, size: true, createdAt: true } } } },
      media: { columns: { id: true, contentType: true, size: true, createdAt: true } },
    },
  });
  return {
    gerado_em: new Date().toISOString(),
    observacao: "Exportação dos seus dados no Planfest (LGPD, art. 18, II e V). Arquivos enviados aparecem só com nome e tamanho; baixe-os pelo seu perfil.",
    conta: user,
    eventos: evs,
    conversas_com_a_ia: convs,
    solicitacoes_enviadas: quotes,
    avaliacoes_escritas: myReviews,
    reclamacoes: myComplaints,
    notificacoes: notifs,
    fornecedor: provider ?? null,
    solicitacoes_recebidas: providerQuotes,
    paginas_de_evento: sites,
    registros_de_acesso: logs,
  };
}

export type DeleteBlock = { quotes: { id: string; status: string }[] };

/** Reservas ou contratações em andamento impedem a exclusão: a outra parte conta com elas. */
export async function deletionBlockers(userId: string): Promise<DeleteBlock> {
  const prov = await db.query.providers.findFirst({ where: eq(providers.ownerId, userId), columns: { id: true } });
  const asParty = prov ? or(eq(bookings.consumerId, userId), eq(bookings.providerId, prov.id)) : eq(bookings.consumerId, userId);
  const rows = await db
    .select({ id: quoteRequests.id, status: quoteRequests.status })
    .from(bookings)
    .innerJoin(events, eq(events.id, bookings.eventId))
    .innerJoin(proposals, eq(proposals.id, bookings.proposalId))
    .innerJoin(quoteRequests, eq(quoteRequests.id, proposals.quoteRequestId))
    .where(and(asParty, inArray(bookings.status, ACTIVE_BOOKING), or(isNull(events.date), sql`${events.date} >= current_date`)));
  return { quotes: rows };
}

/**
 * Exclui a conta a pedido da pessoa. Os dados de identificação são apagados ou substituídos;
 * ficam só registros que a outra parte de uma negociação precisa (solicitações, propostas e
 * contratações, sem nome/contato) e os registros de acesso exigidos pelo Marco Civil.
 */
export async function anonymizeAccount(userId: string): Promise<{ ok: true } | { ok: false; blockers: DeleteBlock }> {
  const blockers = await deletionBlockers(userId);
  if (blockers.quotes.length) return { ok: false, blockers };
  const prov = await db.query.providers.findFirst({ where: eq(providers.ownerId, userId), columns: { id: true } });

  // Solicitações abertas são encerradas pelas regras normais (a outra parte é avisada)
  const openAsConsumer = await db.query.quoteRequests.findMany({ where: and(eq(quoteRequests.consumerId, userId), inArray(quoteRequests.status, OPEN)), columns: { id: true } });
  for (const q of openAsConsumer) await cancelQuote(q.id, userId, "O cliente encerrou a conta no Planfest.").catch(() => {});
  if (prov) {
    const openAsProvider = await db.query.quoteRequests.findMany({ where: and(eq(quoteRequests.providerId, prov.id), inArray(quoteRequests.status, OPEN)), columns: { id: true } });
    for (const q of openAsProvider) await providerSetStatus(q.id, userId, "DECLINED", "O fornecedor encerrou a conta no Planfest.").catch(() => {});
  }

  const scrambled = await hashPassword(randomBytes(32).toString("base64url"));
  await db.transaction(async (tx) => {
    // conversas com a IA (o texto pode ter dados pessoais) e notificações
    const convIds = (await tx.select({ id: aiConversations.id }).from(aiConversations).where(eq(aiConversations.userId, userId))).map((c) => c.id);
    if (convIds.length) await tx.delete(aiConversations).where(inArray(aiConversations.id, convIds));
    await tx.delete(notifications).where(eq(notifications.userId, userId));
    // páginas de evento: convidados, respostas, presentes informados e fotos saem junto (cascata)
    await tx.delete(eventSites).where(eq(eventSites.ownerId, userId));
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await tx.delete(emailTokens).where(eq(emailTokens.userId, userId));
    // eventos sem nenhuma solicitação somem; os demais ficam sem preferências e sem endereço livre
    const owned = await tx.select({ id: events.id }).from(events).where(eq(events.ownerId, userId));
    for (const ev of owned) {
      const used = await tx.query.quoteRequests.findFirst({ where: eq(quoteRequests.eventId, ev.id), columns: { id: true } });
      const booked = await tx.query.bookings.findFirst({ where: eq(bookings.eventId, ev.id), columns: { id: true } });
      if (!used && !booked) {
        await tx.update(aiConversations).set({ eventId: null }).where(eq(aiConversations.eventId, ev.id));
        await tx.delete(events).where(eq(events.id, ev.id));
      } else {
        await tx.update(events).set({ title: "Evento", preferences: {}, locationText: null, anonymousKey: null }).where(eq(events.id, ev.id));
      }
    }
    if (prov) {
      // perfil sai do ar (dono inativo) e perde fotos, documento enviado e contatos
      await tx.delete(providerMedia).where(eq(providerMedia.providerId, prov.id));
      await tx.delete(availability).where(eq(availability.providerId, prov.id));
      await tx
        .update(providers)
        .set({ status: "SUSPENDED", responsibleName: "Conta excluída", email: `excluido+${prov.id}@planfest.invalid`, phone: "", whatsapp: null, addressLine: null, addressNumber: null, addressComplement: null, cep: null })
        .where(eq(providers.id, prov.id));
      await tx.delete(providerCoverage).where(eq(providerCoverage.providerId, prov.id));
      await tx.delete(providerAdminMessages).where(eq(providerAdminMessages.providerId, prov.id));
    }
    await tx
      .update(users)
      .set({
        name: "Conta excluída",
        email: `excluido+${userId}@planfest.invalid`,
        phone: null,
        passwordHash: scrambled,
        status: "ANONYMIZED",
        marketingConsent: false,
        emailVerifiedAt: null,
      })
      .where(eq(users.id, userId));
  });
  return { ok: true };
}

let lastRetentionRun = 0;

/**
 * Prazos de guarda (executa no máximo uma vez por dia, depois de uma resposta):
 * - planejamentos de visitantes sem conta: 90 dias sem uso;
 * - sessões vencidas e códigos/links de e-mail com mais de 30 dias;
 * - IP dos registros de auditoria com mais de 12 meses (o registro da ação continua);
 * - páginas de evento 12 meses após a data da festa.
 */
export async function runRetention(force = false): Promise<Record<string, number>> {
  if (!force && Date.now() - lastRetentionRun < 6 * 3_600_000) return {};
  lastRetentionRun = Date.now();
  const key = "retention_last_run";
  if (!force) {
    const last = await db.query.platformSettings.findFirst({ where: eq(platformSettings.key, key) });
    const at = last ? Date.parse(String((last.value as { at?: string })?.at ?? "")) : 0;
    if (at && Date.now() - at < 20 * 3_600_000) return {};
  }
  await db
    .insert(platformSettings)
    .values({ key, value: { at: new Date().toISOString() } as never })
    .onConflictDoUpdate({ target: platformSettings.key, set: { value: { at: new Date().toISOString() } as never } });

  const anonCut = sql`now() - ${`${ANON_RETENTION_DAYS} days`}::interval`;
  const convs = await db.delete(aiConversations).where(and(isNull(aiConversations.userId), lt(aiConversations.updatedAt, anonCut))).returning({ id: aiConversations.id });
  const evs = await db
    .delete(events)
    .where(
      and(
        isNull(events.ownerId),
        lt(events.updatedAt, anonCut),
        notExists(db.select({ x: sql`1` }).from(aiConversations).where(eq(aiConversations.eventId, events.id))),
      ),
    )
    .returning({ id: events.id });
  // páginas de evento: 12 meses depois da data da festa (ou 12 meses sem alteração, sem data)
  const sites = await db
    .delete(eventSites)
    .where(sql`(${eventSites.date} is not null and ${eventSites.date} < current_date - interval '${sql.raw(String(EVENT_SITE_RETENTION_DAYS))} days') or (${eventSites.date} is null and ${eventSites.updatedAt} < now() - interval '${sql.raw(String(EVENT_SITE_RETENTION_DAYS))} days')`)
    .returning({ id: eventSites.id });
  const sess = await db.delete(sessions).where(lt(sessions.expiresAt, new Date())).returning({ id: sessions.id });
  const toks = await db.delete(emailTokens).where(lt(emailTokens.createdAt, sql`now() - interval '30 days'`)).returning({ id: emailTokens.id });
  const ips = await db
    .update(auditLogs)
    .set({ ip: null })
    .where(and(lt(auditLogs.createdAt, sql`now() - ${`${ACCESS_LOG_RETENTION_DAYS} days`}::interval`), sql`${auditLogs.ip} is not null`))
    .returning({ id: auditLogs.id });
  return { conversas: convs.length, eventos: evs.length, paginas: sites.length, sessoes: sess.length, codigos: toks.length, ips: ips.length };
}
