/**
 * Pix estático (BR Code / "Pix copia e cola"), padrão EMV do Banco Central.
 * O dinheiro vai direto da conta do convidado para a chave Pix do ANFITRIÃO: a Planfest não recebe nem repassa valores.
 */

export type PixKeyType = "CPF" | "CNPJ" | "PHONE" | "EMAIL" | "EVP";

const digits = (s: string) => s.replace(/\D/g, "");

/** Reconhece e normaliza a chave Pix. CPF/CNPJ só com números, celular como +55DDNNNNNNNNN, e-mail em minúsculas. */
export function normalizePixKey(raw: string): { ok: true; key: string; type: PixKeyType } | { ok: false } {
  const s = raw.trim();
  if (!s) return { ok: false };
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return { ok: true, key: s.toLowerCase(), type: "EVP" };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 77) return { ok: true, key: s.toLowerCase(), type: "EMAIL" };
  const d = digits(s);
  if (s.startsWith("+") || /[()\s-]/.test(s) && (d.length === 11 || d.length === 13)) {
    const n = d.startsWith("55") && d.length === 13 ? d : d.length === 11 ? `55${d}` : "";
    if (n.length === 13 && n[4] === "9") return { ok: true, key: `+${n}`, type: "PHONE" };
  }
  if (d.length === 11 && /^[\d.\-\s]+$/.test(s)) return { ok: true, key: d, type: "CPF" };
  if (d.length === 14 && /^[\d./\-\s]+$/.test(s)) return { ok: true, key: d, type: "CNPJ" };
  return { ok: false };
}

/** Texto para o BR Code: sem acentos, só caracteres simples, com limite de tamanho. */
const plain = (s: string, max: number) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 .,\-]/g, "")
    .trim()
    .slice(0, max);

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, "0")}${value}`;

/** CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF), exigido no campo 63. */
export function crc16(payload: string): string {
  let crc = 0xffff;
  for (const ch of new TextEncoder().encode(payload)) {
    crc ^= ch << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Monta o "Pix copia e cola". amountCents opcional (sem valor, o convidado digita no banco).
 * name: até 25 caracteres; city: até 15 (exigências do padrão).
 */
export function pixPayload(o: { key: string; name: string; city: string; amountCents?: number | null; txid?: string; description?: string }): string {
  const gui = field("00", "br.gov.bcb.pix") + field("01", o.key) + (o.description ? field("02", plain(o.description, 40)) : "");
  let p =
    field("00", "01") +
    field("26", gui) +
    field("52", "0000") +
    field("53", "986") +
    (o.amountCents && o.amountCents > 0 ? field("54", (o.amountCents / 100).toFixed(2)) : "") +
    field("58", "BR") +
    field("59", plain(o.name, 25) || "ANFITRIAO") +
    field("60", plain(o.city, 15) || "BRASIL") +
    field("62", field("05", (o.txid ?? "***").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***"));
  p += "6304";
  return p + crc16(p);
}
