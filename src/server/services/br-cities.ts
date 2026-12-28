/**
 * Municípios do Brasil (IBGE) — funções puras para validar e sugerir a cidade digitada.
 * Dados: src/server/data/br-municipios.json (ver README da pasta).
 */
import raw from "../data/br-municipios.json";

export type Municipality = { ibge: string; name: string; uf: string; lat: number; lng: number };
const MUNIS: Municipality[] = (raw as unknown as [string, string, string, number, number][]).map(([ibge, name, uf, lat, lng]) => ({ ibge, name, uf, lat, lng }));

/**
 * Estados aceitos no cadastro de fornecedores. Fase inicial: só o estado do Rio de Janeiro
 * (92 municípios). Para abrir outro estado, acrescente a UF aqui — é decisão de praça (CLAUDE.md §8).
 */
export const PROVIDER_UFS = ["RJ"];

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

/** Com um único estado aceito, basta o nome ("Niterói"); com vários, "Niterói - RJ". */
export const muniLabel = (m: Pick<Municipality, "name" | "uf">, ufs: string[] = PROVIDER_UFS) =>
  ufs.length === 1 && ufs[0] === m.uf ? m.name : `${m.name} - ${m.uf}`;

/** Separa "Niterói - RJ", "Niterói/RJ", "Niterói, RJ", "Niterói (RJ)" ou só "Niterói". */
export function parseCityInput(input: string): { name: string; uf: string | null } {
  const s = input.trim().replace(/\s+/g, " ");
  const m = s.match(/^(.*?)\s*(?:[-–—/,]|\()\s*([A-Za-z]{2})\s*\)?\s*$/);
  if (m && UFS.includes(m[2].toUpperCase())) return { name: m[1].trim(), uf: m[2].toUpperCase() };
  return { name: s, uf: null };
}

export function findMunicipality(
  input: string,
  ufs: string[] = PROVIDER_UFS,
): { ok: true; muni: Municipality } | { ok: false; reason: "not_found" | "ambiguous" | "other_state"; options?: Municipality[] } {
  const { name, uf } = parseCityInput(input);
  const all = BY_NAME.get(normPlace(name)) ?? [];
  const byUf = uf ? all.filter((m) => m.uf === uf) : all;
  const hits = byUf.filter((m) => ufs.includes(m.uf));
  if (hits.length === 1) return { ok: true, muni: hits[0] };
  if (hits.length > 1) return { ok: false, reason: "ambiguous", options: hits };
  // existe no Brasil, mas fora dos estados atendidos
  if (byUf.length) return { ok: false, reason: "other_state", options: byUf };
  return { ok: false, reason: "not_found" };
}

/** Sugestões para o campo de cidade (começa com > contém), só nos estados aceitos. */
export function searchMunicipalities(q: string, limit = 8, ufs: string[] = PROVIDER_UFS): Municipality[] {
  const { name, uf } = parseCityInput(q);
  const n = normPlace(name);
  if (n.length < 2) return [];
  const pool = MUNIS.filter((m) => ufs.includes(m.uf) && (!uf || m.uf === uf));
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


function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

/**
 * Bairro digitado → bairro conhecido da mesma cidade, quando a grafia é quase igual
 * (acentos, 1–2 letras trocadas) ou é o começo inequívoco do nome ("Recreio" → "Recreio dos Bandeirantes").
 * Evita que um erro de digitação crie um bairro novo que não aparece nos filtros do catálogo.
 */
export function closestNeighborhood(input: string, names: string[]): string | null {
  const n = normPlace(input);
  if (n.length < 3) return null;
  const exact = names.find((x) => normPlace(x) === n);
  if (exact) return exact;
  const tol = n.length >= 8 ? 2 : n.length >= 5 ? 1 : 0;
  const scored = names.map((x) => ({ x, d: levenshtein(n, normPlace(x)) })).filter((s) => s.d <= tol).sort((a, b) => a.d - b.d);
  if (scored.length && (scored.length === 1 || scored[0].d < scored[1].d)) return scored[0].x;
  if (n.length >= 5) {
    const pre = names.filter((x) => normPlace(x).startsWith(`${n} `));
    if (pre.length === 1) return pre[0];
  }
  return null;
}

/** Municípios dos estados aceitos para fornecedores (lista de cobertura), em ordem alfabética. */
export function providerMunicipalities(ufs: string[] = PROVIDER_UFS): Municipality[] {
  return MUNIS.filter((m) => ufs.includes(m.uf)).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export const muniByIbge = (ibge: string): Municipality | undefined => MUNIS.find((m) => m.ibge === ibge);

/** Região Metropolitana do Rio de Janeiro (22 municípios; Lei Complementar estadual 184/2018). Atalho do campo de cobertura. */
export const METRO_RJ = [
  "Rio de Janeiro", "Belford Roxo", "Cachoeiras de Macacu", "Duque de Caxias", "Guapimirim", "Itaboraí", "Itaguaí", "Japeri",
  "Magé", "Maricá", "Mesquita", "Nilópolis", "Niterói", "Nova Iguaçu", "Paracambi", "Petrópolis", "Queimados", "Rio Bonito",
  "São Gonçalo", "São João de Meriti", "Seropédica", "Tanguá",
];
