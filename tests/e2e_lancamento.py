# E2E do roteiro de lançamento: admin real, remoção dos dados demo e site limpo.
# Requer: servidor em http://localhost:3000 com seed recém-rodado (APP_ENV diferente de production).
import os, re, subprocess
from playwright.sync_api import sync_playwright, expect
import urllib.parse
from e2e_helpers import planejar

B = "http://localhost:3000"
S = "/home/claude/shots"
DB = os.environ.get("DATABASE_URL", "postgresql://planfest:planfest@localhost:5432/planfest")
sql = lambda q: subprocess.run(["psql", DB, "-Atc", q], capture_output=True, text=True, check=True).stdout.strip()
ok = lambda m: print("✓", m)
errors = []

def login(page, email, pw="planfest123"):
    page.goto(f"{B}/entrar"); page.fill("#email", email); page.fill("#password", pw); page.click("button[type=submit]")
    page.wait_for_load_state("networkidle")

with sync_playwright() as p:
    br = p.chromium.launch()
    def fresh():
        ctx = br.new_context(viewport={"width": 1366, "height": 900}); pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e))); return ctx, pg

    # Antes: faixa de demonstração e fornecedores demo visíveis
    ctx, page = fresh(); page.goto(B)
    expect(page.get_by_text("Ambiente de demonstração")).to_be_visible(); ok("antes: faixa de demonstração visível (há dados demo)")

    # 1) Uma pessoa real cria conta (será a administradora) e outra pede orçamento a um fornecedor demo
    for name, email in [("Miguel Fundador", "miguel@exemplo.com.br"), ("Cliente Real", "real@exemplo.com.br")]:
        c, pg = fresh(); pg.goto(f"{B}/cadastrar")
        pg.fill("input[name=name]", name); pg.fill("input[name=email]", email); pg.fill("input[name=password]", "Senha-forte-2026")
        pg.locator("input[name=consent]").check(); pg.locator("button[type=submit]").click()
        pg.wait_for_url(re.compile(r"/(painel|confirmar-email)")); c.close()
    # com envio de e-mail configurado as contas ficam pendentes de confirmação; aqui o teste as confirma direto
    sql("update users set email_verified_at = now() where email in ('miguel@exemplo.com.br', 'real@exemplo.com.br')")
    real_id = sql("select id from users where email='real@exemplo.com.br'")
    loc = sql("select id from locations where curated limit 1")
    ev = sql(f"insert into events (id, owner_id, title, type, guests, location_id) values (gen_random_uuid()::text, '{real_id}', 'Festa real', 'ANIVERSARIO', 50, '{loc}') returning id").splitlines()[0]
    prov = sql("select id from providers where is_demo limit 1"); cat = sql(f"select category_id from provider_categories where provider_id='{prov}' limit 1")
    sql(f"insert into quote_requests (id, event_id, consumer_id, provider_id, category_id, description) values (gen_random_uuid()::text, '{ev}', '{real_id}', '{prov}', '{cat}', 'Pedido real para fornecedor demo')")
    ok("contas reais criadas; uma delas pediu orçamento a um fornecedor demo")

    # 2) Admin demo não consegue remover; promove a conta real
    login(page, "admin@planfest.demo")
    page.goto(f"{B}/admin/lancamento")
    expect(page.get_by_text("Você está usando o administrador de demonstração")).to_be_visible()
    assert page.locator("input[name=confirm]").count() == 0; ok("admin demo não tem o botão de remoção")
    page.screenshot(path=f"{S}/lanc-01-checklist.png", full_page=True)
    page.goto(f"{B}/admin/usuarios?q=miguel")
    page.get_by_role("button", name=re.compile("Tornar administrador")).click(); page.wait_for_selector("text=Conta promovida a administradora")
    assert sql("select role from users where email='miguel@exemplo.com.br'") == "ADMIN"; ok("conta real promovida a administradora")
    ctx.close()

    # 3) A administradora real remove os dados demo
    ctx, page = fresh(); login(page, "miguel@exemplo.com.br", "Senha-forte-2026"); page.wait_for_url(f"{B}/admin")
    page.goto(f"{B}/admin/lancamento")
    page.fill("input[name=confirm]", "remover errado");
    page.fill("input[name=confirm]", "REMOVER"); page.get_by_role("button", name="Remover dados de demonstração").click()
    page.wait_for_selector("text=Dados de demonstração removidos")
    page.screenshot(path=f"{S}/lanc-02-removido.png", full_page=True)
    counts = sql("select (select count(*) from users where is_demo)||'|'||(select count(*) from providers where is_demo)||'|'||(select count(*) from reviews)||'|'||(select count(*) from quote_requests where provider_id not in (select id from providers))")
    assert counts == "0|0|0|0", counts; ok("nenhuma conta, fornecedor ou avaliação demo restante; sem registros órfãos")
    assert sql("select count(*) from users where email in ('miguel@exemplo.com.br','real@exemplo.com.br')") == "2"
    assert sql(f"select count(*) from events where id='{ev}'") == "1"; ok("contas e evento reais mantidos")
    assert sql("select count(*) from categories") != "0" and sql("select count(*) from locations where curated") != "0"; ok("categorias e bairros de referência mantidos")
    assert sql("select count(*) from audit_logs where action='demo.purge'") == "1"; ok("remoção registrada na auditoria")
    ctx.close()

    # 4) Site limpo: sem faixa, logins demo não funcionam, páginas públicas carregam
    ctx, page = fresh(); page.goto(B)
    assert page.get_by_text("Ambiente de demonstração").count() == 0; ok("faixa de demonstração sumiu")
    page.goto(f"{B}/fornecedores"); assert page.get_by_text("Demonstração").count() == 0; ok("catálogo sem fornecedores demo")
    login(page, "admin@planfest.demo"); expect(page.get_by_text("E-mail ou senha incorretos")).to_be_visible(); ok("login admin@planfest.demo não funciona mais")
    # a IA exige conta: a cliente real (não demo) conversa depois da limpeza
    page.goto(f"{B}/entrar?next=" + urllib.parse.quote(planejar("Aniversário para 40 pessoas na Tijuca com R$ 5 mil"), safe=""))
    page.fill("#email", "real@exemplo.com.br"); page.fill("#password", "Senha-forte-2026"); page.click("button[type=submit]")
    page.wait_for_selector("text=Montei um planejamento", timeout=30000); ok("IA continua funcionando sem fornecedores demo")
    ctx.close()
    print("JS errors:", errors or "nenhum"); br.close()
print("E2E LANÇAMENTO OK")
