import "server-only";
import { and, asc, count, desc, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { db } from "../db";
import { providerAdminMessages, providers, users } from "../db/schema";
import { adminMessageMail, appBaseUrl, sendMail } from "../email";
import { BusinessRuleError } from "@/lib/quote-rules";
import { markNotificationsReadFor, notify } from "./quotes";

/**
 * Conversa administração ↔ fornecedor (uma por fornecedor). Serve para pedir dados que faltam no cadastro,
 * conferir documentos e dar avisos. Não substitui as mensagens da solicitação (cliente ↔ fornecedor).
 */
export const MAX_ADMIN_MESSAGE = 2000;
export const PROVIDER_THREAD_LINK = "/fornecedor/mensagens";
export const adminThreadLink = (providerId: string) => `/admin/mensagens/${providerId}`;

export async function postAdminThreadMessage(input: { providerId: string; authorId: string; fromAdmin: boolean; body: string }) {
  const body = input.body.trim();
  if (body.length < 2) throw new BusinessRuleError("Escreva a mensagem antes de enviar.");
  if (body.length > MAX_ADMIN_MESSAGE) throw new BusinessRuleError(`Mensagem longa demais (máximo de ${MAX_ADMIN_MESSAGE} caracteres).`);
  const prov = await db.query.providers.findFirst({ where: eq(providers.id, input.providerId), with: { owner: { columns: { id: true, name: true, email: true, status: true } } } });
  if (!prov) throw new BusinessRuleError("Fornecedor não encontrado.");
  await db.insert(providerAdminMessages).values({ providerId: prov.id, authorId: input.authorId, fromAdmin: input.fromAdmin, body });
  if (input.fromAdmin) {
    // a resposta da equipe marca como lidas as mensagens do fornecedor
    await markThreadRead(prov.id, "admin");
    if (prov.owner.status === "ACTIVE") {
      await notify(prov.owner.id, "ADMIN_MESSAGE", "Nova mensagem da equipe Planfest", body.slice(0, 140), PROVIDER_THREAD_LINK);
      // e-mail só avisa (sem o conteúdo), no máximo um por conversa enquanto houver mensagem da equipe não lida
      const [unread] = await db.select({ n: count() }).from(providerAdminMessages).where(and(eq(providerAdminMessages.providerId, prov.id), eq(providerAdminMessages.fromAdmin, true), isNull(providerAdminMessages.readAt)));
      if (unread.n === 1) await sendMail(adminMessageMail(prov.owner.email, prov.owner.name, `${await appBaseUrl()}${PROVIDER_THREAD_LINK}`));
    }
  } else {
    await markThreadRead(prov.id, "provider");
    const admins = await db.query.users.findMany({ where: and(eq(users.role, "ADMIN"), eq(users.status, "ACTIVE")), columns: { id: true } });
    for (const a of admins) await notify(a.id, "PROVIDER_MESSAGE", `Mensagem de ${prov.tradeName}`, body.slice(0, 140), adminThreadLink(prov.id));
  }
}

/** Quem abre a conversa lê as mensagens do outro lado. side = quem está lendo. */
export async function markThreadRead(providerId: string, side: "admin" | "provider") {
  await db
    .update(providerAdminMessages)
    .set({ readAt: new Date() })
    .where(and(eq(providerAdminMessages.providerId, providerId), eq(providerAdminMessages.fromAdmin, side === "provider"), isNull(providerAdminMessages.readAt)));
}

export async function openThread(providerId: string, reader: { id: string; side: "admin" | "provider" }) {
  await markThreadRead(providerId, reader.side);
  await markNotificationsReadFor(reader.id, reader.side === "admin" ? adminThreadLink(providerId) : PROVIDER_THREAD_LINK);
  return db.query.providerAdminMessages.findMany({
    where: eq(providerAdminMessages.providerId, providerId),
    with: { author: { columns: { name: true, role: true } } },
    orderBy: asc(providerAdminMessages.createdAt),
  });
}

/** Mensagens da equipe ainda não lidas pelo fornecedor (contador da navegação). */
export async function unreadForProvider(providerId: string): Promise<number> {
  const [r] = await db.select({ n: count() }).from(providerAdminMessages).where(and(eq(providerAdminMessages.providerId, providerId), eq(providerAdminMessages.fromAdmin, true), isNull(providerAdminMessages.readAt)));
  return r.n;
}

/** Conversas com mensagem do fornecedor ainda não lida pela equipe. */
export async function unreadThreadsForAdmin(): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(distinct ${providerAdminMessages.providerId})::int` })
    .from(providerAdminMessages)
    .where(and(eq(providerAdminMessages.fromAdmin, false), isNull(providerAdminMessages.readAt)));
  return r.n;
}

/** Caixa de entrada da administração: uma linha por fornecedor com conversa, mais recentes primeiro. */
export async function adminInbox() {
  const rows = await db
    .select({
      providerId: providerAdminMessages.providerId,
      last: max(providerAdminMessages.createdAt),
      unread: sql<number>`count(*) filter (where not ${providerAdminMessages.fromAdmin} and ${providerAdminMessages.readAt} is null)::int`,
      total: count(),
    })
    .from(providerAdminMessages)
    .groupBy(providerAdminMessages.providerId)
    .orderBy(desc(max(providerAdminMessages.createdAt)));
  if (!rows.length) return [];
  const provs = await db.query.providers.findMany({ where: inArray(providers.id, rows.map((r) => r.providerId)), columns: { id: true, tradeName: true, status: true, isDemo: true } });
  const lastMsgs = await Promise.all(
    rows.map((r) => db.query.providerAdminMessages.findFirst({ where: eq(providerAdminMessages.providerId, r.providerId), orderBy: desc(providerAdminMessages.createdAt), columns: { body: true, fromAdmin: true } })),
  );
  const byId = new Map(provs.map((p) => [p.id, p]));
  return rows.map((r, i) => ({ ...r, provider: byId.get(r.providerId)!, lastBody: lastMsgs[i]?.body ?? "", lastFromAdmin: lastMsgs[i]?.fromAdmin ?? true })).filter((r) => r.provider);
}
