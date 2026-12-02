// Revisão de segurança de 01/12/2026
import { describe, expect, it } from "vitest";
import { safeInternalPath } from "@/lib/safe-path";

describe("redirecionamento só para caminhos internos", () => {
  it("aceita caminhos do próprio site", () => {
    expect(safeInternalPath("/painel")).toBe("/painel");
    expect(safeInternalPath("/planejar?c=abc&pedir=1")).toBe("/planejar?c=abc&pedir=1");
  });
  it("recusa variações que o navegador transforma em outro site", () => {
    for (const evil of ["//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "https://evil.example", "javascript:alert(1)", "", null, undefined, 42]) {
      expect(safeInternalPath(evil)).toBeNull();
    }
  });
});
