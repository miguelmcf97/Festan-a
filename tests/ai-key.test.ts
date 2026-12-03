import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("endereço da API da Anthropic", async () => {
  const { anthropicBaseUrl } = await import("@/server/ai/key-source");
  it("chave própria ignora o endereço do AI Gateway da Netlify", () => {
    expect(anthropicBaseUrl("sk-ant-propria", { NETLIFY_AI_GATEWAY_KEY: "gw", ANTHROPIC_BASE_URL: "https://ai-gateway.netlify.app/anthropic" } as never)).toBe("https://api.anthropic.com");
  });
  it("chave do gateway usa o gateway", () => {
    expect(anthropicBaseUrl("gw", { NETLIFY_AI_GATEWAY_KEY: "gw", NETLIFY_AI_GATEWAY_URL: "https://gw.netlify" } as never)).toBe("https://gw.netlify");
  });
  it("simulador dos testes continua valendo", () => {
    expect(anthropicBaseUrl("teste", { ANTHROPIC_BASE_URL: "http://localhost:4012" } as never)).toBe("http://localhost:4012");
  });
});
