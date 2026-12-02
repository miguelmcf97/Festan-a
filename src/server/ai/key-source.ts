import "server-only";

/**
 * De onde vem a chave da IA em uso:
 *  - "own": chave própria da Anthropic (ANTHROPIC_API_KEY definida por nós) — custo cobrado pela Anthropic;
 *  - "netlify-gateway": AI Gateway da Netlify (chave injetada por ela quando não definimos a nossa) —
 *    custo sai dos créditos da Netlify, os mesmos que pagam os deploys;
 *  - "none": sem chave — a assistente roda em modo demonstração (regras, sem custo).
 */
export type AiKeySource = "own" | "netlify-gateway" | "none";

export function aiKeySource(): AiKeySource {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || process.env.AI_PROVIDER === "demo-rules") return "none";
  const gw = process.env.NETLIFY_AI_GATEWAY_KEY;
  if ((gw && key === gw) || /netlify/i.test(process.env.ANTHROPIC_BASE_URL ?? "")) return "netlify-gateway";
  return "own";
}
