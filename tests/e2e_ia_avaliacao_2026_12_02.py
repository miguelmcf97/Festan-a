# E2E (02/12/2026): avaliação das respostas da IA ("Esta resposta ajudou?") e a tela Administração → Assistente de IA.
# Requer: servidor em http://localhost:3000 com seed recém-rodado, APP_ENV=staging, AI_PROVIDER=demo-rules.
import os, re, subprocess
from playwright.sync_api import sync_playwright, expect
from e2e_helpers import new_account, login_to

B = "http://localhost:3000"
DB = os.environ.get("DATABASE_URL", "postgresql://planfest:planfest@localhost:5432/planfest")
sql = lambda q: subprocess.run(["psql", DB, "-Atc", q], capture_output=True, text=True, check=True).stdout.strip()
ok = lambda m: print("✓", m)
errors = []

with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={"width": 1280, "height": 900}); page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
    login_to(page, new_account(), "/planejar")  # a assistente exige conta desde 04/12/2026
    page.locator("#chat-input").fill("Aniversário de 30 anos em Botafogo para 40 pessoas, orçamento de 6 mil")
    page.keyboard.press("Enter")
    fb = page.get_by_text("Esta resposta ajudou?")
    expect(fb.first).to_be_visible(timeout=30000); ok("resposta da IA mostra “Esta resposta ajudou?”")
    page.get_by_role("button", name="Não ajudou").first.click()
    page.get_by_placeholder("O que faltou? (opcional)").fill("Queria sugestões de buffet vegano")
    page.get_by_role("button", name="Enviar", exact=True).click()
    expect(page.get_by_text("Obrigado! Vamos usar isso para melhorar.")).to_be_visible()
    row = sql("select feedback || '|' || feedback_note || '|' || prompt_version from ai_messages where feedback is not null order by feedback_at desc limit 1")
    assert row.startswith("-1|Queria sugestões de buffet vegano|planner-"), row; ok("avaliação negativa e comentário gravados com a versão do prompt")

    url = page.url; page.goto(url)
    expect(page.get_by_text("Obrigado! Vamos usar isso para melhorar.").first).to_be_visible(); ok("avaliação continua marcada ao reabrir a conversa")

    # outra pessoa não consegue avaliar a resposta
    msg_id = sql("select id from ai_messages where feedback = -1 order by feedback_at desc limit 1")
    other = br.new_context().new_page(); other.goto(B)
    r = other.request.post(f"{B}/api/ai/avaliacao", data={"messageId": msg_id, "value": 1}, headers={"Origin": B})
    assert r.status == 404, r.status; ok("só quem conversou pode avaliar a resposta")
    r = other.request.post(f"{B}/api/ai/avaliacao", data={"messageId": msg_id, "value": 1}, headers={"Origin": "https://evil.example"})
    assert r.status == 403, r.status; ok("avaliação de outra origem é recusada")

    adm = br.new_context().new_page()
    adm.goto(f"{B}/entrar"); adm.fill("#email", "admin@planfest.demo"); adm.fill("#password", "planfest123"); adm.click("button[type=submit]"); adm.wait_for_load_state("networkidle")
    adm.goto(f"{B}/admin/ia")
    expect(adm.get_by_role("heading", name="Respostas que não ajudaram")).to_be_visible()
    expect(adm.get_by_text("Queria sugestões de buffet vegano")).to_be_visible()
    expect(adm.get_by_text(re.compile(r"Aniversário de 30 anos em Botafogo"))).to_be_visible()
    ok("Administração → Assistente de IA mostra pergunta, resposta e comentário")
    expect(adm.get_by_role("heading", name="Custos", exact=True)).to_be_visible()
    expect(adm.get_by_text("Sem chave: modo demonstração")).to_be_visible()
    for txt in ["Gasto no mês", "Projeção do mês", "Por conversa (30 dias)", "Custo por dia (últimos 14 dias)"]:
        expect(adm.get_by_text(txt).first).to_be_visible()
    adm.screenshot(path="/tmp/admin_ia.png", full_page=True)
    ok("seção de custos: origem da chave, gasto e projeção do mês, custo por conversa e por dia")
    adm.goto(f"{B}/admin"); expect(adm.get_by_role("link", name=re.compile("Ver custos, uso e avaliações da IA"))).to_be_visible()
    ok("Indicadores levam aos custos da IA")
    br.close()

assert not errors, errors
print("\nAvaliação da IA: todos os cenários passaram.")
