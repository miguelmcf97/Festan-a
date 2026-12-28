import "server-only";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { isValidCep, onlyCepDigits } from "@/lib/cep";
import { db } from "../db";
import { providerCoverage, providerMedia } from "../db/schema";
import { muniByIbge, PROVIDER_UFS, type Municipality } from "./br-cities";

// ───────────── CEP ─────────────

export type CepResult = { cep: string; street: string; neighborhood: string; city: string; uf: string };

async function getJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { Accept: "application/json" } });
    if (!r.ok) return null;
    return (await r.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Consulta o CEP (ViaCEP; reserva: BrasilAPI). `CEP_LOOKUP=off` desliga (testes, sem rede). */
export async function lookupCep(cepRaw: string): Promise<CepResult | null> {
  if (process.env.CEP_LOOKUP === "off") return null;
  const cep = onlyCepDigits(cepRaw);
  if (!isValidCep(cep)) return null;
  const v = await getJson(`https://viacep.com.br/ws/${cep}/json/`);
  if (v && !v.erro && v.localidade)
    return { cep, street: String(v.logradouro ?? ""), neighborhood: String(v.bairro ?? ""), city: String(v.localidade), uf: String(v.uf ?? "") };
  const b = await getJson(`https://brasilapi.com.br/api/cep/v1/${cep}`);
  if (b && b.city) return { cep, street: String(b.street ?? ""), neighborhood: String(b.neighborhood ?? ""), city: String(b.city), uf: String(b.state ?? "") };
  return null;
}

// ───────────── Endereço e cobertura (cadastro e perfil) ─────────────

export const addressSchema = z.object({
  cep: z
    .string({ message: "Informe o CEP" })
    .trim()
    .refine(isValidCep, "CEP inválido. Use os 8 números, ex.: 24220-000")
    .transform(onlyCepDigits),
  addressLine: z.string({ message: "Informe a rua" }).trim().min(3, "Informe a rua (logradouro)").max(120),
  addressNumber: z.string({ message: "Informe o número" }).trim().min(1, "Informe o número (ou S/N)").max(12),
  addressComplement: z.string().trim().max(60).optional(),
});
export type ProviderAddress = z.infer<typeof addressSchema>;

export const ADDRESS_ERRORS_EN: Record<string, string> = {
  "Informe o CEP": "Enter the postal code (CEP)",
  "CEP inválido. Use os 8 números, ex.: 24220-000": "Invalid CEP. Use the 8 digits, e.g. 24220-000",
  "Informe a rua": "Enter the street",
  "Informe a rua (logradouro)": "Enter the street",
  "Informe o número": "Enter the number",
  "Informe o número (ou S/N)": "Enter the number (or S/N)",
  "Escolha pelo menos uma cidade que você atende": "Choose at least one city you serve",
};

/** Lê os campos de endereço do formulário. Erros vêm com o nome do campo. */
export function parseAddress(fd: FormData): { ok: true; data: ProviderAddress } | { ok: false; errors: Record<string, string> } {
  const raw = Object.fromEntries(["cep", "addressLine", "addressNumber", "addressComplement"].map((k) => [k, String(fd.get(k) ?? "").trim() || undefined]));
  const r = addressSchema.safeParse(raw);
  if (r.success) return { ok: true, data: r.data };
  const errors: Record<string, string> = {};
  for (const i of r.error.issues) errors[String(i.path[0])] ??= i.message;
  return { ok: false, errors };
}

/** Municípios marcados no campo de cobertura (`coverage` = códigos IBGE), só dos estados aceitos. */
export function parseCoverage(fd: FormData): Municipality[] {
  const out = new Map<string, Municipality>();
  for (const v of fd.getAll("coverage").map(String)) {
    const m = muniByIbge(v);
    if (m && PROVIDER_UFS.includes(m.uf)) out.set(m.ibge, m);
  }
  return [...out.values()];
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function saveCoverage(tx: Tx | typeof db, providerId: string, munis: Municipality[]) {
  await tx.delete(providerCoverage).where(eq(providerCoverage.providerId, providerId));
  if (munis.length) await tx.insert(providerCoverage).values(munis.map((m) => ({ providerId, ibgeCode: m.ibge, city: m.name, uf: m.uf })));
}

export async function coverageOf(providerId: string) {
  return db.select().from(providerCoverage).where(eq(providerCoverage.providerId, providerId)).orderBy(providerCoverage.city);
}

// ───────────── Perfil completo ─────────────

export type MissingKey = "address" | "coverage" | "photos" | "document" | "price";
export const MISSING_LABEL: Record<MissingKey, [string, string]> = {
  address: ["Endereço da base com CEP", "Base address with CEP"],
  coverage: ["Cidades que você atende", "Cities you serve"],
  photos: ["Fotos do seu trabalho", "Photos of your work"],
  document: ["Documento para o selo de verificado (cartão CNPJ ou documento com foto)", "Document for the verified badge (CNPJ card or photo ID)"],
  price: ["Faixa de preço (a partir de)", "Price range (from)"],
};
/** Obrigatórios: sem eles o painel do fornecedor leva à tela de completar o perfil. */
export const REQUIRED_KEYS: MissingKey[] = ["address", "coverage"];

/** O que falta no cadastro (usado no painel do fornecedor e na conversa com a administração). */
export async function providerMissing(p: { id: string; cep: string | null; addressLine: string | null; priceMin: number | null }): Promise<MissingKey[]> {
  const [[cov], media] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(providerCoverage).where(eq(providerCoverage.providerId, p.id)),
    db.select({ kind: providerMedia.kind, n: sql<number>`count(*)::int` }).from(providerMedia).where(eq(providerMedia.providerId, p.id)).groupBy(providerMedia.kind),
  ]);
  const missing: MissingKey[] = [];
  if (!p.cep || !p.addressLine) missing.push("address");
  if (!cov.n) missing.push("coverage");
  if (!media.find((m) => m.kind === "PHOTO")?.n) missing.push("photos");
  if (!media.find((m) => m.kind === "DOCUMENT")?.n) missing.push("document");
  if (p.priceMin == null) missing.push("price");
  return missing;
}

/** Endereço ou cobertura faltando → o fornecedor é levado à tela de completar (continua visível na busca). */
export async function needsCompletion(p: { id: string; cep: string | null; addressLine: string | null }): Promise<boolean> {
  if (!p.cep || !p.addressLine) return true;
  const [cov] = await db.select({ n: sql<number>`count(*)::int` }).from(providerCoverage).where(eq(providerCoverage.providerId, p.id));
  return !cov.n;
}
