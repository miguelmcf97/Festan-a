import { NextResponse } from "next/server";
import { getActiveLocations } from "@/server/services/catalog-cache";
import { findMunicipality, muniLabel, normPlace, searchMunicipalities } from "@/server/services/locations";

/**
 * Sugestões para os campos livres de local do fornecedor.
 * GET /api/locais?cidade=nit        → municípios do Brasil ("Niterói - RJ")
 * GET /api/locais?bairros=Niterói - RJ → bairros da lista de referência dessa cidade (o campo continua livre)
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const headers = { "Cache-Control": "public, max-age=3600" };
  const q = url.searchParams.get("cidade");
  if (q != null) return NextResponse.json({ cidades: searchMunicipalities(q.slice(0, 60)).map((m) => muniLabel(m)) }, { headers });
  const c = url.searchParams.get("bairros");
  if (c != null) {
    const found = findMunicipality(c.slice(0, 80));
    if (!found.ok) return NextResponse.json({ bairros: [] }, { headers });
    const all = await getActiveLocations();
    const bairros = all.filter((l) => l.state === found.muni.uf && normPlace(l.city) === normPlace(found.muni.name)).map((l) => l.name);
    return NextResponse.json({ bairros }, { headers });
  }
  return NextResponse.json({ error: "Informe ?cidade= ou ?bairros=" }, { status: 400 });
}
