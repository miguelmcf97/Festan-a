import { describe, expect, it } from "vitest";
import { crc16, normalizePixKey, pixPayload } from "@/lib/pix";

describe("Pix copia e cola", () => {
  it("calcula o CRC do exemplo do manual do BR Code (Banco Central)", () => {
    const body = "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304";
    expect(crc16(body)).toBe("1D3D");
  });

  it("monta o payload com valor, nome e cidade sem acento", () => {
    const p = pixPayload({ key: "123e4567-e12b-12d1-a456-426655440000", name: "Fulano de Tal", city: "BRASILIA" });
    expect(p).toBe("00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D");
    const v = pixPayload({ key: "fulano@exemplo.com", name: "João Câmara", city: "Niterói", amountCents: 15000 });
    expect(v).toContain("5406150.00");
    expect(v).toContain("5911Joao Camara");
    expect(v).toContain("6007Niteroi");
    expect(v.slice(-8, -4)).toBe("6304");
    expect(crc16(v.slice(0, -4))).toBe(v.slice(-4));
  });

  it("reconhece os tipos de chave", () => {
    expect(normalizePixKey("fulano@Exemplo.com")).toEqual({ ok: true, key: "fulano@exemplo.com", type: "EMAIL" });
    expect(normalizePixKey("(21) 99876-5432")).toEqual({ ok: true, key: "+5521998765432", type: "PHONE" });
    expect(normalizePixKey("123.456.789-09")).toEqual({ ok: true, key: "12345678909", type: "CPF" });
    expect(normalizePixKey("12.345.678/0001-95")).toEqual({ ok: true, key: "12345678000195", type: "CNPJ" });
    expect(normalizePixKey("123e4567-e12b-12d1-a456-426655440000").ok).toBe(true);
    expect(normalizePixKey("qualquer coisa").ok).toBe(false);
  });
});
