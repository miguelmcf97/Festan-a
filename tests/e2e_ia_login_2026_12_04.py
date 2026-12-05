"""IA só com conta (04/12/2026): visitante vê o convite, o texto volta após o cadastro/login e é enviado."""
# Servidor com MAIL_OUTBOX_DIR=/tmp/planfest-outbox (o código de confirmação é lido da caixa de saída).
import glob, json, os, re, time
from playwright.sync_api import sync_playwright, expect
B = "http://localhost:3000"; S = "/home/claude/shots"
OUT = os.environ.get("MAIL_OUTBOX_DIR", "/tmp/planfest-outbox")
def ok(m): print("OK -", m)
def code_for(to, timeout=10):
    t0 = time.time()
    while time.time() - t0 < timeout:
        for f in sorted(glob.glob(f"{OUT}/*.json"), reverse=True):
            m = json.load(open(f))
            if m["to"] == to: return re.search(r"\b(\d{6})\b", m["text"]).group(1)
        time.sleep(0.25)
    raise AssertionError(f"código para {to} não chegou")
with sync_playwright() as p:
    br = p.chromium.launch()
    errors = []
    # API recusa visitante
    ctx = br.new_context(viewport={"width": 1366, "height": 900}); page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(B)
    r = page.request.post(f"{B}/api/ai/chat", data={"message": "oi"}, headers={"Origin": B})
    assert r.status == 401 and r.json()["code"] == "AI_LOGIN", r.status; ok("API da IA recusa visitante (401 AI_LOGIN)")
    # Home: aviso de conta e envio leva ao convite com o texto guardado
    expect(page.get_by_text("A assistente é para quem tem conta")).to_be_visible(); ok("home avisa que a assistente exige conta")
    texto = "Aniversário para 40 pessoas na Tijuca com R$ 5 mil"
    page.fill("#hero-q", texto); page.get_by_role("button", name="Planejar minha festa").click()
    page.wait_for_url(re.compile(r"/planejar\?q="))
    expect(page.get_by_role("heading", name="Crie sua conta para usar a assistente")).to_be_visible()
    expect(page.get_by_text(texto)).to_be_visible(); assert page.locator("#chat-input").count() == 0
    page.screenshot(path=f"{S}/ia-login-convite.png", full_page=True); ok("/planejar mostra o convite com o texto digitado, sem chat")
    # Cadastro → volta ao planejar e a IA responde ao texto guardado
    page.get_by_role("link", name="Criar conta grátis").click(); page.wait_for_url(re.compile(r"/cadastrar\?next="))
    email = f"ia{int(time.time())}@exemplo.com.br"
    page.fill("#name", "Teste IA"); page.fill("#email", email); page.fill("#password", "senhaSegura123")
    for cb in page.locator("input[type=checkbox][required]").all(): cb.check()
    page.locator("form button[type=submit]").click()
    page.wait_for_url(re.compile(r"/confirmar-email\?next="), timeout=20000)
    # e-mail ainda não confirmado: a API também recusa (403 AI_VERIFY)
    r = page.request.post(f"{B}/api/ai/chat", data={"message": "oi"}, headers={"Origin": B})
    assert r.status == 403 and r.json()["code"] == "AI_VERIFY", r.status; ok("API recusa conta com e-mail não confirmado (403 AI_VERIFY)")
    page.fill("#code", code_for(email)); page.get_by_role("button", name="Confirmar e-mail").click()
    page.wait_for_url(re.compile(r"/planejar\?"), timeout=20000)
    page.wait_for_selector("text=Você tem 2 de 3 mensagens", timeout=20000)
    expect(page.get_by_text(texto).first).to_be_visible(); ok("após o cadastro o texto é enviado à assistente (saldo 2 de 3)")
    page.screenshot(path=f"{S}/ia-login-depois.png", full_page=True)
    # Já tenho conta: login também volta com o texto
    v = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True).new_page(); v.on("pageerror", lambda e: errors.append(str(e)))
    v.goto(f"{B}/planejar?q=Festa+de+15+anos+para+100+pessoas")
    v.screenshot(path=f"{S}/ia-login-convite-mobile.png", full_page=True)
    v.get_by_role("link", name="Já tenho conta").click(); v.wait_for_url(re.compile(r"/entrar\?next="))
    v.fill("#email", "fornecedor@planfest.demo"); v.fill("#password", "planfest123"); v.click("button[type=submit]")
    v.wait_for_url(re.compile(r"/planejar\?q="), timeout=20000); v.wait_for_selector("#chat-input", timeout=20000)
    ok("fornecedor logado também usa a assistente (login volta ao planejar)")
    br.close()
print("JS errors:", errors or "nenhum")
