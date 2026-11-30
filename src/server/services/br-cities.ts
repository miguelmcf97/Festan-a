/**
 * Municípios do Brasil (IBGE) — funções puras para validar e sugerir a cidade digitada.
 * Dados: src/server/data/br-municipios.json (ver README da pasta).
 */
import raw from "../data/br-municipios.json";

export type Municipality = { ibge: string; name: string; uf: string; lat: number; lng: number };
const MUNIS: Municipality[] = (raw as unknown as [string, string, string, number, number][]).map(([ibge, name, uf, lat, lng]) => ({ ibge, name, uf, lat, lng }));

export const UFS = ["AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO"];

export const normPlace = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const BY_NAME = new Map<string, Municipality[]>();
for (const m of MUNIS) {
  const k = normPlace(m.name);
  BY_NAME.set(k, [...(BY_NAME.get(k) ?? []), m]);
}

export const muniLabel = (m: Pick<Municipality, "name" | "uf">) => `${m.name} - ${m.uf}`;

/** Separa "Niterói - RJ", "Niterói/RJ", "Niterói, RJ", "Niterói (RJ)" ou só "Niterói". */
export function parseCityInput(input: string): { name: string; uf: string | null } {
  const s = input.trim().replace(/\s+/g, " ");
  const m = s.match(/^(.*?)\s*(?:[-–—/,]|\()\s*([A-Za-z]{2})\s*\)?\s*$/);
  if (m && UFS.includes(m[2].toUpperCase())) return { name: m[1].trim(), uf: m[2].toUpperCase() };
  return { name: s, uf: null };
}

export function findMunicipality(input: string): { ok: true; muni: Municipality } | { ok: false; reason: "not_found" | "ambiguous"; options?: Municipality[] } {
  const { name, uf } = parseCityInput(input);
  const all = BY_NAME.get(normPlace(name)) ?? [];
  const hits = uf ? all.filter((m) => m.uf === uf) : all;
  if (hits.length === 1) return { ok: true, muni: hits[0] };
  if (hits.length > 1) return { ok: false, reason: "ambiguous", options: hits };
  return { ok: false, reason: "not_found" };
}

/** Sugestões para o campo de cidade (começa com > contém; RJ primeiro por ser a praça piloto). */
export function searchMunicipalities(q: string, limit = 8): Municipality[] {
  const { name, uf } = parseCityInput(q);
  const n = normPlace(name);
  if (n.length < 2) return [];
  const pool = uf ? MUNIS.filter((m) => m.uf === uf) : MUNIS;
  const scored: { m: Municipality; s: number }[] = [];
  for (const m of pool) {
    const k = normPlace(m.name);
    const s = k === n ? 0 : k.startsWith(n) ? 1 : k.includes(` ${n}`) ? 2 : k.includes(n) ? 3 : -1;
    if (s >= 0) scored.push({ m, s: s * 10 + (m.uf === "RJ" ? 0 : 1) });
  }
  return scored
    .sort((a, b) => a.s - b.s || a.m.name.localeCompare(b.m.name, "pt-BR"))
    .slice(0, limit)
    .map((x) => x.m);
}

const SMALL = new Set(["de", "da", "do", "das", "dos", "e"]);
/** "barra DA tijuca" → "Barra da Tijuca" */
export function tidyNeighborhood(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .split(" ")
    .map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

