// Testes das correções do teste de usabilidade de 28/11/2026.
import { describe, expect, it } from "vitest";
import { parseEventUpdate } from "@/server/ai/event-input";
import { extractEventInfo } from "@/server/ai/extract";
import { finalizeLastReply } from "@/server/ai/reply-guard";
import { mentionedWeekdays, weekdayMismatch } from "@/lib/weekday";
import { plural } from "@/lib/plural";

const today = new Date("2026-11-28T12:00:00Z");

describe("item 1 — dados do evento vindos da IA são lidos campo a campo", () => {
  it("aproveita campos fora do formato em vez de rejeitar a chamada inteira", () => {
    const { data, ignored } = parseEventUpdate(
      { tipo: "aniversario infantil", data: "14/03", bairro_ou_cidade: "Jacarepaguá", convidados: "80", orcamento_total_reais: "R$ 8 mil", preferencias: "brinquedos e churrasco" },
      today,
    );
    expect(data).toMatchObject({ tipo: "ANIVERSARIO_INFANTIL", data: "2027-03-14", bairro_ou_cidade: "Jacarepaguá", convidados: 80, orcamento_total_reais: 8000 });
    expect(data.preferencias).toEqual({ observacoes: "brinquedos e churrasco" });
    expect(ignored).toEqual([]);
  });
  it("ignora só o campo inválido e avisa qual foi", () => {
    const { data, ignored } = parseEventUpdate({ tipo: "CASAMENTO", data: "2027-02-30", convidados: 0 }, today);
    expect(data.tipo).toBe("CASAMENTO");
    expect(data.data).toBeUndefined();
    expect(ignored).toEqual(["data", "convidados"]);
  });
  it("aceita orçamento com milhar e decimal brasileiros", () => {
    expect(parseEventUpdate({ orcamento_total_reais: "8.500,50" }).data.orcamento_total_reais).toBe(8500.5);
    expect(parseEventUpdate({ orcamento_total_reais: 12000 }).data.orcamento_total_reais).toBe(12000);
  });
});

describe("item 1 — extração por regras (rede de segurança)", () => {
  it("a mensagem do teste preenche tipo, data, local, convidados e orçamento", () => {
    const ex = extractEventInfo("Aniversário de 6 anos para 80 pessoas em Jacarepaguá, dia 14/03, R$ 8 mil, brinquedos e churrasco", today);
    expect(ex).toMatchObject({ type: "ANIVERSARIO_INFANTIL", guests: 80, budgetCents: 800_000, date: "2027-03-14", locationHint: "jacarepagua" });
    expect(ex.serviceKeywords).toEqual(expect.arrayContaining(["churrasco", "brinquedos-inflaveis"]));
  });
  it("aniversário de adulto continua adulto", () => {
    expect(extractEventInfo("Aniversário de 40 anos para 60 pessoas").type).toBe("ANIVERSARIO");
  });
  it('"tira o churrasco" remove a categoria', () => {
    expect(extractEventInfo("tira o churrasco").removeKeywords).toContain("churrasco");
  });
});

describe("item 3 — última mensagem não oferece próximos passos", () => {
  it("remove perguntas e ofertas e fecha com a orientação final", () => {
    const out = finalizeLastReply("Montei o planejamento. Revise os cards. Posso buscar buffet também? Se quiser, eu procuro DJ.", "pt");
    expect(out).toContain("Montei o planejamento. Revise os cards.");
    expect(out).not.toMatch(/Posso buscar|Se quiser|\?/);
    expect(out).toContain("Esta foi sua última mensagem");
  });
});

describe("item 15 — dia da semana x data", () => {
  it("sábado com 22/01/2027 (sexta) gera alerta", () => {
    expect(weekdayMismatch("Festa no sábado à noite", "2027-01-22")).toBe("Atenção: 22/01/2027 é sexta-feira, não sábado. Confira a data.");
  });
  it("não alerta quando bate ou quando não há dia citado", () => {
    expect(weekdayMismatch("Festa no sábado", "2027-01-23")).toBeNull();
    expect(weekdayMismatch("Festa de 80 pessoas", "2027-01-22")).toBeNull();
  });
  it("não confunde palavras comuns com dias", () => {
    expect(mentionedWeekdays("quero a segunda opção de buffet no quintal")).toEqual([]);
    expect(mentionedWeekdays("numa sexta à noite")).toEqual([5]);
  });
});

describe("item 16 — pluralização", () => {
  it("usa singular e plural corretos", () => {
    expect(plural(1, "reserva", "reservas")).toBe("1 reserva");
    expect(plural(3, "avaliação", "avaliações")).toBe("3 avaliações");
    expect(plural(0, "reserva", "reservas")).toBe("0 reservas");
  });
});

describe("2º teste — valores da IA só do servidor", () => {
  it("lê os formatos de valor em reais", async () => {
    const { amountsInText } = await import("@/server/ai/reply-guard");
    expect(amountsInText("cerca de R$ 4.650 e R$ 1.234,56, ou R$ 8 mil, R$ 6,6 mil, R$ 950")).toEqual([465_000, 123_456, 800_000, 660_000, 95_000]);
  });
  it("remove frases com valor inventado e autocorreções, mantendo os valores do plano", async () => {
    const { stripUnbackedAmounts } = await import("@/server/ai/reply-guard");
    const allowed = [800_000, 660_000, 2_330_000];
    const r = stripUnbackedAmounts("Montei o plano. O custo deve ficar em cerca de R$ 4.650. A estimativa vai de R$ 6.600 a R$ 23.300. Corrijo minha mensagem anterior.", allowed);
    expect(r.text).toBe("Montei o plano. A estimativa vai de R$ 6.600 a R$ 23.300.");
    expect(r.removed).toHaveLength(2);
  });
});

