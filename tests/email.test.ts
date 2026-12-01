import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "evil.example" }) }));

describe("e-mails transacionais", async () => {
  const mail = await import("@/server/email");

  it("código de confirmação traz os 6 dígitos e escapa o nome", () => {
    const m = mail.verificationCodeMail("a@b.com", "<script>x</script> Silva", "042913", "pt");
    expect(m.subject).toContain("042913");
    expect(m.html).toContain("042913");
    expect(m.html).not.toContain("<script>");
    expect(m.text).toContain("042913");
  });

  it("link de redefinição aparece no botão e em texto, escapado", () => {
    const m = mail.passwordResetMail("a@b.com", "Ana", "https://planfest.test/redefinir-senha?token=abc&x=1", "en");
    expect(m.subject).toMatch(/Reset/);
    expect(m.html).toContain("token=abc&amp;x=1");
    expect(m.text).toContain("https://planfest.test/redefinir-senha?token=abc&x=1");
  });

  it("em produção o link usa APP_URL e nunca o cabeçalho Host", async () => {
    const old = { ...process.env };
    process.env.APP_ENV = "production";
    delete process.env.APP_URL;
    await expect(mail.appBaseUrl()).rejects.toThrow(/APP_URL/);
    process.env.APP_URL = "https://planfest.com.br/";
    await expect(mail.appBaseUrl()).resolves.toBe("https://planfest.com.br");
    process.env = old;
  });
});
