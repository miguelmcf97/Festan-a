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

  it("remetente padrão: conta do SMTP (Gmail) ou remetente de testes da Resend", () => {
    const old = { ...process.env };
    delete process.env.MAIL_FROM; delete process.env.RESEND_API_KEY;
    process.env.SMTP_USER = "miguel@gmail.com";
    expect(mail.mailFrom()).toBe("Planfest <miguel@gmail.com>");
    process.env.RESEND_API_KEY = "re_x";
    expect(mail.mailFrom()).toBe("Planfest <onboarding@resend.dev>");
    process.env.MAIL_FROM = "Planfest <oi@planfest.com.br>";
    expect(mail.mailFrom()).toBe("Planfest <oi@planfest.com.br>");
    process.env = old;
  });

  it("em produção sem APP_URL usa o endereço da Netlify gravado no build", async () => {
    const old = { ...process.env };
    process.env.APP_ENV = "production"; delete process.env.APP_URL;
    process.env.NETLIFY_SITE_URL = "https://festan-a.netlify.app/";
    await expect(mail.appBaseUrl()).resolves.toBe("https://festan-a.netlify.app");
    process.env = old;
  });

  it("explica o erro 535 do Gmail em português", () => {
    expect(mail.explainMailError("Invalid login: 535-5.7.8 Username and Password not accepted")).toMatch(/SENHA DE APP/);
  });

  it("explica o erro 534 (senha normal no lugar da senha de app)", () => {
    expect(mail.explainMailError("Invalid login: 534-5.7.9 Application-specific password required")).toMatch(/senha NORMAL/);
  });
});
