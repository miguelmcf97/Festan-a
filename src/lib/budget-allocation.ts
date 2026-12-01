/**
 * Distribuição do orçamento entre os serviços do planejamento (função pura, testada).
 *
 * Regra (2º teste de usabilidade, 30/11/2026): nenhum serviço recebe verba sugerida abaixo do
 * mínimo estimado. Antes, a verba era proporcional ao ponto médio e podia ficar abaixo do mínimo
 * (ex.: Churrasqueiros R$ 2.450 contra mínimo de R$ 2.800).
 * 1. Reserva de 8% para imprevistos — reduzida (até zero) se faltar dinheiro para os mínimos.
 * 2. Se cabe: cada serviço recebe o mínimo e a sobra é repartida pela folga (máx − mín) × peso da
 *    prioridade, sem passar do máximo; o que sobrar volta para a reserva.
 * 3. Se não cabe: os mínimos são garantidos por ordem de prioridade (essenciais primeiro); os
 *    serviços que não couberem ficam "fora do orçamento" (verba 0) e são listados num alerta.
 */
export type Priority = "ESSENTIAL" | "RECOMMENDED" | "OPTIONAL";
export type AllocLine = { estMin: number; estMax: number; priority: Priority; allocated: number; outOfBudget?: boolean };

const WEIGHT: Record<Priority, number> = { ESSENTIAL: 1, RECOMMENDED: 0.85, OPTIONAL: 0.7 };
const ORDER: Record<Priority, number> = { ESSENTIAL: 0, RECOMMENDED: 1, OPTIONAL: 2 };
const STEP = 5000; // arredonda em R$ 50

export function allocateBudget<L extends AllocLine>(lines: L[], budget: number): { reserve: number; outOfBudget: L[] } {
  const sumMin = lines.reduce((s, l) => s + l.estMin, 0);
  let reserve = Math.round((budget * 0.08) / STEP) * STEP;
  if (budget - reserve < sumMin) reserve = Math.max(0, Math.min(reserve, budget - sumMin));
  const distributable = budget - reserve;
  const outOfBudget: L[] = [];

  if (distributable >= sumMin) {
    lines.forEach((l) => {
      l.allocated = l.estMin;
      l.outOfBudget = false;
    });
    let surplus = distributable - sumMin;
    // reparte a sobra em rodadas, respeitando o máximo de cada serviço
    for (let round = 0; round < 4 && surplus >= STEP; round++) {
      const open = lines.filter((l) => l.allocated < l.estMax);
      const w = open.map((l) => Math.max(l.estMax - l.allocated, 0) * WEIGHT[l.priority]);
      const sw = w.reduce((s, x) => s + x, 0);
      if (!sw) break;
      let given = 0;
      open.forEach((l, i) => {
        const add = Math.min(Math.floor((surplus * w[i]) / sw / STEP) * STEP, l.estMax - l.allocated);
        l.allocated += add;
        given += add;
      });
      if (!given) break;
      surplus -= given;
    }
    reserve += surplus; // o que não coube em nenhum serviço fica como reserva
  } else {
    let remaining = distributable;
    const byPriority = [...lines].sort((a, b) => ORDER[a.priority] - ORDER[b.priority]);
    for (const l of byPriority) {
      if (remaining >= l.estMin) {
        l.allocated = l.estMin;
        l.outOfBudget = false;
        remaining -= l.estMin;
      } else {
        l.allocated = 0;
        l.outOfBudget = true;
        outOfBudget.push(l);
      }
    }
    reserve += remaining;
  }
  return { reserve, outOfBudget };
}
