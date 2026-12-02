// Verba por serviço nunca abaixo do mínimo estimado (2º teste de usabilidade, 30/11/2026)
import { describe, expect, it } from "vitest";
import { allocateBudget, type AllocLine } from "@/lib/budget-allocation";

const L = (estMin: number, estMax: number, priority: AllocLine["priority"] = "ESSENTIAL"): AllocLine => ({ estMin, estMax, priority, allocated: 0 });

describe("allocateBudget", () => {
  it("com orçamento suficiente, todo serviço recebe ao menos o mínimo e no máximo o máximo", () => {
    // caso do teste: churrasqueiros, doces, fotografia + espaço
    const lines = [L(280_000, 600_000), L(80_000, 200_000, "RECOMMENDED"), L(100_000, 300_000, "OPTIONAL"), L(250_000, 500_000)];
    const { reserve, outOfBudget } = allocateBudget(lines, 1_000_000);
    for (const l of lines) {
      expect(l.allocated).toBeGreaterThanOrEqual(l.estMin);
      expect(l.allocated).toBeLessThanOrEqual(l.estMax);
    }
    expect(outOfBudget).toEqual([]);
    expect(lines.reduce((s, l) => s + l.allocated, 0) + reserve).toBe(1_000_000);
    expect(reserve).toBeGreaterThanOrEqual(80_000);
  });
  it("reduz a reserva antes de cortar serviços", () => {
    const lines = [L(500_000, 800_000), L(400_000, 600_000)];
    const { reserve, outOfBudget } = allocateBudget(lines, 950_000);
    expect(outOfBudget).toEqual([]);
    expect(lines.map((l) => l.allocated)).toEqual([500_000, 400_000]);
    expect(reserve).toBe(50_000);
  });
  it("sem dinheiro para todos os mínimos, garante os essenciais e deixa os demais fora do orçamento", () => {
    const lines = [L(100_000, 300_000, "OPTIONAL"), L(500_000, 900_000), L(300_000, 500_000, "RECOMMENDED")];
    const { outOfBudget } = allocateBudget(lines, 700_000);
    expect(lines[1].allocated).toBe(500_000);
    expect(lines[2].allocated).toBe(0);
    expect(lines[0].allocated).toBe(100_000);
    expect(outOfBudget).toEqual([lines[2]]);
    for (const l of lines) expect(l.allocated === 0 || l.allocated >= l.estMin).toBe(true);
  });
  it("sobra além dos máximos volta para a reserva", () => {
    const lines = [L(100_000, 150_000)];
    const { reserve } = allocateBudget(lines, 1_000_000);
    expect(lines[0].allocated).toBe(150_000);
    expect(reserve).toBe(850_000);
  });
});
