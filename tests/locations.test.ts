// Bairro e cidade livres no cadastro do fornecedor (30/11/2026)
import { describe, expect, it } from "vitest";
import { findMunicipality, parseCityInput, searchMunicipalities, tidyNeighborhood } from "@/server/services/br-cities";

describe("cidade digitada", () => {
  it("entende os formatos comuns de cidade + UF", () => {
    expect(parseCityInput("Niterói - RJ")).toEqual({ name: "Niterói", uf: "RJ" });
    expect(parseCityInput("Campinas/SP")).toEqual({ name: "Campinas", uf: "SP" });
    expect(parseCityInput("Belo Horizonte, mg")).toEqual({ name: "Belo Horizonte", uf: "MG" });
    expect(parseCityInput("Recife (PE)")).toEqual({ name: "Recife", uf: "PE" });
    expect(parseCityInput("Duque de Caxias")).toEqual({ name: "Duque de Caxias", uf: null });
  });
  it("encontra qualquer município do Brasil, com ou sem acento", () => {
    const r = findMunicipality("niteroi");
    expect(r.ok && r.muni).toMatchObject({ name: "Niterói", uf: "RJ", ibge: "3303302" });
    const m = findMunicipality("Chapecó - SC");
    expect(m.ok && m.muni.name).toBe("Chapecó");
  });
  it("pede o estado quando o nome existe em mais de um", () => {
    const r = findMunicipality("Bom Jesus");
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toBe("ambiguous");
    expect(findMunicipality("Bom Jesus - PI").ok).toBe(true);
  });
  it("recusa cidade inexistente", () => {
    expect(findMunicipality("Cidade Inventada - RJ")).toEqual({ ok: false, reason: "not_found" });
  });
  it("sugere municípios enquanto se digita, RJ primeiro", () => {
    const s = searchMunicipalities("sao gon").map((m) => `${m.name} - ${m.uf}`);
    expect(s[0]).toBe("São Gonçalo - RJ");
    expect(searchMunicipalities("rio de jan")[0]).toMatchObject({ name: "Rio de Janeiro", uf: "RJ" });
  });
});

describe("bairro digitado", () => {
  it("padroniza maiúsculas sem mexer nas preposições", () => {
    expect(tidyNeighborhood("  barra DA   tijuca ")).toBe("Barra da Tijuca");
    expect(tidyNeighborhood("jardim das flores")).toBe("Jardim das Flores");
  });
});
