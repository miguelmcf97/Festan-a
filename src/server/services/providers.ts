import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db";
import { providers, users } from "../db/schema";

export const MAX_PROVIDER_CATEGORIES = 3;
export const MAX_PROVIDER_PHOTOS = 8;

export async function myProvider(userId: string) {
  return db.query.providers.findFirst({ where: eq(providers.ownerId, userId), with: { categories: { with: { category: true } }, location: true } });
}

/**
 * Único critério de visibilidade pública de um fornecedor: cadastro APROVADO e conta do dono ATIVA.
 * Suspender o fornecedor OU o usuário dono tira o fornecedor do catálogo, da busca, das
 * recomendações da IA, das contagens da home, da página pública e dos pedidos de orçamento.
 */
export function publicProviderWhere() {
  return and(
    eq(providers.status, "APPROVED"),
    inArray(providers.ownerId, db.select({ id: users.id }).from(users).where(eq(users.status, "ACTIVE"))),
  )!;
}
