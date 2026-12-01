// Simulador da API do Claude para o E2E do 2º teste: responde com atraso (como a IA real, 15–20 s
// encurtados para ~3 s por etapa), monta o plano por ferramenta e, no texto final, escreve um valor
// inventado e uma "autocorreção" — que o servidor precisa remover.
// Uso: PORT=4012 node tests/mock-anthropic-lento.mjs
import http from "node:http";
const DELAY = Number(process.env.DELAY_MS ?? 3000);
const sse = (res, ev, data) => res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
http
  .createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const b = JSON.parse(body || "{}");
    const last = b.messages[b.messages.length - 1];
    const afterTools = Array.isArray(last.content) && last.content.some((c) => c.type === "tool_result");
    await sleep(DELAY);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    sse(res, "message_start", { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: b.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 900, output_tokens: 1 } } });
    if (!afterTools) {
      const input = {
        evento: { tipo: "ANIVERSARIO_INFANTIL", data: "2027-03-14", bairro_ou_cidade: "Jacarepaguá", convidados: 80, orcamento_total_reais: 8000 },
        itens: [
          { categoria_slug: "espaco-de-festas", prioridade: "ESSENTIAL" },
          { categoria_slug: "churrasco", prioridade: "ESSENTIAL" },
          { categoria_slug: "brinquedos-inflaveis", prioridade: "ESSENTIAL" },
          { categoria_slug: "doces-e-bolos", prioridade: "RECOMMENDED" },
          { categoria_slug: "fotografia", prioridade: "OPTIONAL" },
        ],
      };
      sse(res, "content_block_start", { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "t1", name: "montar_planejamento", input: {} } });
      sse(res, "content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(input) } });
      sse(res, "content_block_stop", { type: "content_block_stop", index: 0 });
      sse(res, "message_delta", { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { output_tokens: 150 } });
    } else {
      const text = "Montei o planejamento da festa. O total deve ficar em cerca de R$ 4.650. Corrijo minha mensagem anterior sobre os valores. Revise os cards ao lado e peça orçamentos.";
      sse(res, "content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
      sse(res, "content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } });
      sse(res, "content_block_stop", { type: "content_block_stop", index: 0 });
      sse(res, "message_delta", { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 60 } });
    }
    sse(res, "message_stop", { type: "message_stop" });
    res.end();
  })
  .listen(Number(process.env.PORT ?? 4012), () => console.log("mock lento na porta", process.env.PORT ?? 4012));
