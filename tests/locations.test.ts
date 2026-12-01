// Bairro e município livres no cadastro do fornecedor — estado do Rio de Janeiro (30/11/2026)
import { describe, expect, it } from "vitest";
import { findMunicipality, muniLabel, parseCityInput, searchMunicipalities, tidyNeighborhood } from "@/server/services/br-cities";

describe("município digitado", () => {
  it("entende o nome com ou sem a UF", () => {
    expect(parseCityInput("Niterói - RJ")).toEqual({ name: "Niterói", uf: "RJ" });
    expect(parseCityInput("Petrópolis/rj")).toEqual({ name: "Petrópolis", uf: "RJ" });
    expect(parseCityInput("Duque de Caxias")).toEqual({ name: "Duque de Caxias", uf: null });
  });
  it("aceita qualquer município do RJ, com ou sem acento", () => {
    const r = findMunicipality("niteroi");
    expect(r.ok && r.muni).toMatchObject({ name: "Niterói", uf: "RJ", ibge: "3303302" });
    expect(findMunicipality("Cabo Frio - RJ").ok).toBe(true);
    expect(findMunicipality("São João da Barra").ok).toBe(true);
  });
  it("recusa municípios de outros estados (fase inicial: só RJ)", () => {
    expect(findMunicipality("Chapecó - SC")).toMatchObject({ ok: false, reason: "other_state" });
    expect(findMunicipality("Campinas")).toMatchObject({ ok: false, reason: "other_state" });
    // "Bom Jesus" existe em outros estados; no RJ o município é "Bom Jesus do Itabapoana"
    expect(findMunicipality("Bom Jesus")).toMatchObject({ ok: false, reason: "other_state" });
  });
  it("recusa município inexistente", () => {
    expect(findMunicipality("Cidade Inventada")).toEqual({ ok: false, reason: "not_found" });
  });
  it("sugere só municípios do RJ, sem a sigla", () => {
    const s = searchMunicipalities("sao").map((m) => muniLabel(m));
    expect(s).toContain("São Gonçalo");
    expect(searchMunicipalities("sao", 100).every((m) => m.uf === "RJ")).toBe(true);
    expect(searchMunicipalities("campinas")).toEqual([]);
  });
});

describe("bairro digitado", () => {
  it("padroniza maiúsculas sem mexer nas preposições", () => {
    expect(tidyNeighborhood("  barra DA   tijuca ")).toBe("Barra da Tijuca");
    expect(tidyNeighborhood("jardim das flores")).toBe("Jardim das Flores");
  });
});

describe("bairro com erro de digitação (2º teste)", () => {
  it("aproxima de um bairro conhecido da mesma cidade", async () => {
    const { closestNeighborhood } = await import("@/server/services/br-cities");
    const rio = ["Barra da Tijuca", "Jacarepaguá", "Recreio dos Bandeirantes", "Tijuca", "Méier", "Freguesia", "Taquara"];
    expect(closestNeighborhood("jacarepagua", rio)).toBe("Jacarepaguá");
    expect(closestNeighborhood("Barra da Tijuka", rio)).toBe("Barra da Tijuca");
    expect(closestNeighborhood("recreio", rio)).toBe("Recreio dos Bandeirantes");
    expect(closestNeighborhood("Meier", rio)).toBe("Méier");
    expect(closestNeighborhood("Taquaral", rio)).toBe("Taquara");
  });
  it("não força bairros diferentes", async () => {
    const { closestNeighborhood } = await import("@/server/services/br-cities");
    const rio = ["Barra da Tijuca", "Tijuca", "Méier"];
    expect(closestNeighborhood("Vila Isabel", rio)).toBeNull();
    expect(closestNeighborhood("Barra", ["Barra da Tijuca", "Barra de Guaratiba"])).toBeNull();
  });
});
