# E2E no celular (390×844, toque): jornadas principais de cada perfil com a navegação de app.
# Rodar com o servidor ligado e o seed recém-aplicado: python3 tests/e2e_mobile.py
import re
from playwright.sync_api import sync_playwright, expect
B="http://localhost:3000"
def ctx(br): 
    c=br.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True); return c, c.new_page()
def login(pg,email,nxt=""):
    pg.goto(f"{B}/entrar"+(f"?next={nxt}" if nxt else "")); pg.fill("#email",email); pg.fill("#password","planfest123"); pg.click("button[type=submit]"); pg.wait_for_load_state("networkidle")
errs=[]
with sync_playwright() as p:
    br=p.chromium.launch()
    # Visitante: CTA → folha → login → volta com a folha aberta (#orcamento)
    c,pg=ctx(br); pg.on("pageerror",lambda e: errs.append(str(e)))
    pg.goto(f"{B}/fornecedores/recanto-serra-azul"); pg.get_by_role("button", name="Solicitar orçamento").click()
    expect(pg.get_by_role("dialog", name="Solicitar orçamento")).to_be_visible()
    pg.keyboard.press("Escape"); expect(pg.get_by_role("dialog")).to_have_count(0)
    pg.get_by_role("button", name="Solicitar orçamento").click()
    pg.get_by_role("dialog").get_by_role("link", name="Já tenho conta").click(); pg.wait_for_url("**/entrar**")
    pg.fill("#email","cliente@planfest.demo"); pg.fill("#password","planfest123"); pg.click("button[type=submit]")
    pg.wait_for_url("**/fornecedores/recanto-serra-azul**"); pg.wait_for_timeout(800)
    dlg=pg.get_by_role("dialog", name="Solicitar orçamento"); expect(dlg).to_be_visible()
    print("visitante → login → folha de orçamento reaberta: OK")
    # Cliente envia pela folha (evento novo)
    dlg.locator("#q-ev").select_option("new"); dlg.locator("#q-g").fill("60")
    dlg.locator("#q-d").fill("2027-03-20"); dlg.locator("#q-l").select_option(index=1)
    dlg.locator("#q-desc").fill("Aniversário de 40 anos com piscina, das 12h às 18h.")
    dlg.get_by_role("button", name="Enviar solicitação de orçamento").click()
    expect(dlg.get_by_text("Acompanhar no meu painel")).to_be_visible(timeout=15000)
    pg.screenshot(path="/tmp/m_quote_sent.png")
    print("cliente envia orçamento pelo celular: OK")
    pg.keyboard.press("Escape"); expect(pg.get_by_role("dialog")).to_have_count(0)
    # Aba Festas mostra o pedido
    pg.get_by_role("navigation", name="Navegação principal").get_by_role("link", name=re.compile("Festas")).click(); pg.wait_for_url("**/painel")
    expect(pg.get_by_text("Recanto Serra Azul").first).to_be_visible(); print("barra inferior → Festas: OK")
    # Menu Mais → Sair
    pg.get_by_role("button", name=re.compile("Mais")).click(); pg.get_by_role("dialog").get_by_role("button", name="Sair da conta").click(); pg.wait_for_load_state("networkidle")
    expect(pg.get_by_role("navigation", name="Navegação principal").get_by_role("link", name="Entrar")).to_be_visible(); print("menu Mais → sair: OK")
    c.close()
    # Fornecedor: bloqueia um dia livre na agenda tocando nele
    c,pg=ctx(br); pg.on("pageerror",lambda e: errs.append(str(e))); login(pg,"fornecedor@planfest.demo")
    pg.get_by_role("navigation", name="Navegação principal").get_by_role("link", name="Agenda").click(); pg.wait_for_url("**/fornecedor/agenda")
    pg.goto(f"{B}/fornecedor/agenda?mes=2027-02")
    free=pg.get_by_role("button", name=re.compile(r"^Bloquear \d")).first; lbl=free.get_attribute("aria-label"); free.click()
    pg.wait_for_selector("text=Data bloqueada na agenda"); print("fornecedor bloqueia dia no celular: OK", lbl)
    pg.get_by_role("button", name=re.compile("^Liberar "+re.escape(lbl.replace("Bloquear ","")))).first.click(); pg.wait_for_selector("text=Data liberada")
    c.close()
    # Admin: aprova cadastro pelo card
    c,pg=ctx(br); pg.on("pageerror",lambda e: errs.append(str(e))); login(pg,"admin@planfest.demo")
    pg.get_by_role("navigation", name="Navegação principal").get_by_role("link", name=re.compile("Fornecedores")).click(); pg.wait_for_url("**/admin/fornecedores")
    btn=pg.get_by_role("button", name=re.compile("^Aprovar"))
    if btn.count():
        btn.first.click(); pg.wait_for_selector("text=aprovado."); print("admin aprova no celular: OK")
    else: print("admin: nada para aprovar")
    c.close(); br.close()
print("JS errors:", errs or "nenhum")
assert not errs
print("E2E mobile OK")
