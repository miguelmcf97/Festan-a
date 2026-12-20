import { NextResponse } from "next/server";
import { clientIp } from "@/server/auth";
import { isValidCep, onlyCepDigits } from "@/lib/cep";
import { lookupCep } from "@/server/services/provider-profile";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";

/**
 * GET /api/cep?cep=24220000 → { ok, cep, street, neighborhood, city, uf } (ViaCEP, com BrasilAPI de reserva).
 * Só preenche o formulário: o servidor valida de novo ao salvar. Fora do ar → o formulário continua manual.
 */
export async function GET(req: Request) {
  const cep = onlyCepDigits(new URL(req.url).searchParams.get("cep") ?? "");
  if (!isValidCep(cep)) return NextResponse.json({ ok: false, error: "CEP inválido. Use os 8 números." }, { status: 400 });
  const rl = await rateLimit(`cep:${await clientIp()}`, LIMITS.cepLookup.limit, LIMITS.cepLookup.windowMs);
  if (!rl.ok) return NextResponse.json({ ok: false, error: "Muitas consultas de CEP. Preencha o endereço à mão." }, { status: 429 });
  const r = await lookupCep(cep);
  if (!r) return NextResponse.json({ ok: false, error: "Não encontramos este CEP agora. Confira o número ou preencha o endereço à mão." }, { status: 404 });
  return NextResponse.json({ ok: true, ...r }, { headers: { "Cache-Control": "public, max-age=86400" } });
}
