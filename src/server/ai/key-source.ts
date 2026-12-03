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
  if (gw) return key === gw ? "netlify-gateway" : "own";
  if (/netlify/i.test(process.env.ANTHROPIC_BASE_URL ?? "")) return "netlify-gateway";
  return "own";
}

/**
 * Endereço da API para a chave em uso. Chave própria da Anthropic → API oficial, mesmo que a Netlify
 * tenha deixado ANTHROPIC_BASE_URL apontando para o AI Gateway dela (a chave própria não vale lá).
 * Chave do gateway → endereço do gateway. Outro ANTHROPIC_BASE_URL (ex.: simulador dos testes) é respeitado.
 */
export function anthropicBaseUrl(key: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const gwKey = env.NETLIFY_AI_GATEWAY_KEY;
  const base = env.ANTHROPIC_BASE_URL;
  if (gwKey && key === gwKey) return env.NETLIFY_AI_GATEWAY_URL || base;
  if (base && /netlify/i.test(base)) return "https://api.anthropic.com";
  return base || undefined;
}
