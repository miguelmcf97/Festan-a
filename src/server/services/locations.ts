import "server-only";
import { and, eq } from "drizzle-orm";
import { haversineKm } from "@/lib/geo";
import { slugify } from "@/lib/format";
import { db } from "../db";
import { locations } from "../db/schema";
import { closestNeighborhood, findMunicipality, muniLabel, normPlace, tidyNeighborhood, type Municipality } from "./br-cities";
export { findMunicipality, muniLabel, normPlace, searchMunicipalities } from "./br-cities";

/**
 * Bairro e município digitados livremente pelo fornecedor, dentro dos estados aceitos (PROVIDER_UFS — hoje só o RJ).
 * - O município é conferido na base do IBGE, que dá as coordenadas do centro.
 * - O bairro é livre. Se coincidir com um bairro da lista de referência da praça, reaproveitamos esse local
 *   (mantém a busca por bairro do cliente funcionando); senão, tentamos localizar o bairro
 *   (OpenStreetMap/Nominatim) e, se não der, usamos o centro do município.
 */

/** Localiza o bairro no OpenStreetMap (Nominatim). Melhor esforço: 3,5 s de limite e resultado perto do município. */
async function geocodeNeighborhood(neighborhood: string, m: Municipality): Promise<{ lat: number; lng: number } | null> {
  if ((process.env.GEOCODER ?? "nominatim") === "off") return null;
  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "1");
    url.searchParams.set("countrycodes", "br");
    url.searchParams.set("q", `${neighborhood}, ${m.name}, ${m.uf}, Brasil`);
    const res = await fetch(url, {
      headers: { "User-Agent": `Planfest/1.0 (${process.env.APP_URL ?? "https://festan-a.netlify.app"})`, "Accept-Language": "pt-BR" },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return null;
    const [hit] = (await res.json()) as { lat: string; lon: string }[];
    if (!hit) return null;
    const p = { lat: Number(hit.lat), lng: Number(hit.lon) };
    // descarta homônimos longe do município (municípios grandes como o Rio têm ~70 km de ponta a ponta)
    return Number.isFinite(p.lat) && haversineKm(p, m) <= 60 ? p : null;
  } catch {
    return null;
  }
}

/** snappedFrom: o que a pessoa digitou, quando foi aproximado de um bairro conhecido ("Jacarepagua" → "Jacarepaguá"). */
export type ResolvedLocation = { ok: true; id: string; label: string; name: string; snappedFrom?: string } | { ok: false; field: "city" | "neighborhood"; error: [string, string] };

/** Converte bairro + cidade digitados em um registro de `locations` (reaproveita o que já existe). */
export async function resolveProviderLocation(input: { neighborhood?: string | null; city?: string | null }): Promise<ResolvedLocation> {
  const cityIn = (input.city ?? "").trim();
  const nbIn = (input.neighborhood ?? "").trim().replace(/\s+/g, " ");
  if (!cityIn) return { ok: false, field: "city", error: ["Informe o município", "Enter the municipality"] };
  const found = findMunicipality(cityIn);
  if (!found.ok) {
    if (found.reason === "other_state")
      return { ok: false, field: "city", error: ["Por enquanto, aceitamos fornecedores apenas no estado do Rio de Janeiro. Informe um município do RJ.", "For now we only accept vendors in the state of Rio de Janeiro. Enter a municipality in RJ."] };
    if (found.reason === "ambiguous") {
      const ex = found.options!.slice(0, 3).map((o) => muniLabel(o)).join(", ");
      return { ok: false, field: "city", error: [`Há mais de uma cidade com esse nome. Informe o estado, ex.: ${ex}`, `There is more than one city with this name. Add the state, e.g. ${ex}`] };
    }
    return { ok: false, field: "city", error: [`Não encontramos o município “${cityIn}” no estado do Rio de Janeiro. Confira a grafia e escolha uma das sugestões (ex.: Niterói)`, `We could not find the municipality “${cityIn}” in the state of Rio de Janeiro. Check the spelling and pick a suggestion (e.g. Niterói)`] };
  }
  const m = found.muni;
  if (nbIn.length < 2 || nbIn.length > 60) return { ok: false, field: "neighborhood", error: ["Informe o bairro (ex.: Centro)", "Enter the neighborhood (e.g. Centro)"] };

  // 1) Bairro já conhecido na mesma cidade (lista da praça primeiro, depois os digitados por outros
  //    fornecedores), aceitando pequenas diferenças de grafia
  const known = await db
    .select({ id: locations.id, name: locations.name, city: locations.city, curated: locations.curated })
    .from(locations)
    .where(and(eq(locations.state, m.uf), eq(locations.active, true)));
  const sameCity = known.filter((l) => normPlace(l.city) === normPlace(m.name));
  for (const pool of [sameCity.filter((l) => l.curated), sameCity.filter((l) => !l.curated)]) {
    const hitName = closestNeighborhood(nbIn, pool.map((l) => l.name));
    const hit = hitName ? pool.find((l) => l.name === hitName) : null;
    if (hit) {
      const snapped = normPlace(hit.name) !== normPlace(nbIn);
      return { ok: true, id: hit.id, name: hit.name, label: `${hit.name} — ${muniLabel(m)}`, snappedFrom: snapped ? nbIn : undefined };
    }
  }

  // 2) Local já criado com o mesmo nome
  const name = tidyNeighborhood(nbIn);
  const slug = slugify(`${name} ${m.name} ${m.uf}`);
  const existing = await db.query.locations.findFirst({ where: eq(locations.slug, slug), columns: { id: true } });
  if (existing) return { ok: true, id: existing.id, name, label: `${name} — ${muniLabel(m)}` };

  // 3) Novo local: coordenadas do bairro, ou o centro do município
  const geo = await geocodeNeighborhood(name, m);
  await db
    .insert(locations)
    .values({ name, city: m.name, state: m.uf, slug, lat: geo?.lat ?? m.lat, lng: geo?.lng ?? m.lng, curated: false, ibgeCode: m.ibge, precision: geo ? "NEIGHBORHOOD" : "CITY", active: true })
    .onConflictDoNothing({ target: locations.slug });
  const row = await db.query.locations.findFirst({ where: eq(locations.slug, slug), columns: { id: true } });
  return { ok: true, id: row!.id, name, label: `${name} — ${muniLabel(m)}` };
}

/** Valores para preencher os campos a partir de um local salvo. */
export function locationToInputs(l: { name: string; city: string; state: string } | null | undefined): { neighborhood: string; city: string } {
  if (!l) return { neighborhood: "", city: "" };
  // Na lista de referência, municípios sem bairro aparecem com o próprio nome da cidade (ex.: "Maricá")
  return { neighborhood: l.name === l.city ? "Centro" : l.name, city: muniLabel({ name: l.city, uf: l.state }) };
}
