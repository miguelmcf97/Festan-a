import "server-only";
import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { db } from "../db";
import { bookings, complaints, notifications, providers, quoteRequests, reviews } from "../db/schema";
import type { CurrentUser } from "../auth";
import { unreadForProvider, unreadThreadsForAdmin } from "./admin-messages";

/**
 * Contadores da navegação (barra inferior do celular e cabeçalho):
 * só o que pede uma ação da pessoa agora.
 */
export type NavBadges = {
  unread: number;
  /** Cliente: propostas para avaliar ou perguntas do fornecedor. Fornecedor: pedidos novos + reservas a confirmar. */
  todo: number;
  /** Admin: cadastros de fornecedor aguardando aprovação. */
  approvals: number;
  /** Admin: avaliações pendentes + reclamações abertas. */
  moderation: number;
  /** Fornecedor: mensagens da equipe não lidas. Admin: conversas com mensagem de fornecedor não lida. */
  messages: number;
};

export async function navBadges(user: CurrentUser | null): Promise<NavBadges> {
  const empty: NavBadges = { unread: 0, todo: 0, approvals: 0, moderation: 0, messages: 0 };
  if (!user) return empty;
  const unreadQ = db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));

  if (user.role === "CONSUMER") {
    const [[u], [q]] = await Promise.all([
      unreadQ,
      db.select({ n: count() }).from(quoteRequests).where(and(eq(quoteRequests.consumerId, user.id), inArray(quoteRequests.status, ["QUOTED", "AWAITING_INFO"]))),
    ]);
    return { ...empty, unread: u.n, todo: q.n };
  }

  if (user.role === "PROVIDER") {
    const prov = await db.query.providers.findFirst({ where: eq(providers.ownerId, user.id), columns: { id: true } });
    const [[u], q, b, m] = await Promise.all([
      unreadQ,
      prov ? db.select({ n: count() }).from(quoteRequests).where(and(eq(quoteRequests.providerId, prov.id), eq(quoteRequests.status, "NEW"))) : Promise.resolve([{ n: 0 }]),
      prov ? db.select({ n: count() }).from(bookings).where(and(eq(bookings.providerId, prov.id), eq(bookings.status, "PENDING_CONFIRMATION"))) : Promise.resolve([{ n: 0 }]),
      prov ? unreadForProvider(prov.id) : Promise.resolve(0),
    ]);
    return { ...empty, unread: u.n, todo: q[0].n + b[0].n, messages: m };
  }

  const [[u], [p], [r], [c], m] = await Promise.all([
    unreadQ,
    db.select({ n: count() }).from(providers).where(eq(providers.status, "PENDING_REVIEW")),
    db.select({ n: count() }).from(reviews).where(eq(reviews.status, "PENDING")),
    db.select({ n: count() }).from(complaints).where(inArray(complaints.status, ["OPEN", "IN_REVIEW"])),
    unreadThreadsForAdmin(),
  ]);
  return { ...empty, unread: u.n, approvals: p.n, moderation: r.n + c.n, messages: m };
}
