import { describe, expect, it } from "vitest";
import { paletteOf, templateForEventType, templateOf, TEMPLATES } from "@/lib/site-templates";

describe("modelos da página", () => {
  it("sugere o modelo pelo tipo da festa e cai no clássico", () => {
    expect(templateForEventType("CASAMENTO")).toBe("casamento");
    expect(templateForEventType("ANIVERSARIO_INFANTIL")).toBe("infantil");
    expect(templateForEventType("CHA_REVELACAO")).toBe("cha");
    expect(templateForEventType("OUTRO")).toBe("classico");
    expect(templateOf("inexistente").key).toBe("classico");
  });
  it("usa a primeira paleta quando a salva não é do modelo", () => {
    expect(paletteOf(templateOf("casamento"), "arcoiris").key).toBe("marfim");
    expect(paletteOf(templateOf("infantil"), "safari").key).toBe("safari");
  });
  it("todo modelo tem textos nos dois idiomas", () => {
    for (const t of Object.values(TEMPLATES)) for (const c of Object.values(t.copy)) expect(c.pt && c.en).toBeTruthy();
  });
});
