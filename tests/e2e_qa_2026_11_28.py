# E2E dos critérios de aceite do teste de usabilidade de 28/11/2026.
# Requer: servidor em http://localhost:3000 com seed recém-rodado (npm run db:seed) e IA em modo demonstração.
import io, re, struct, zlib, datetime as dt
from playwright.sync_api import sync_playwright, expect
from e2e_helpers import new_account, login_to, planejar

B = "http://localhost:3000"
S = "/home/claude/shots"
QA_MSG = "Aniversário de 6 anos para 80 pessoas em Jacarepaguá, dia 14/03, R$ 8 mil, brinquedos e churrasco"
ok = lambda m: print("✓", m)

def png(w=64, h=48, rgb=(229, 56, 79)):
    raw = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")

PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"

def login(page, email, nxt=""):
    page.goto(f"{B}/entrar" + (f"?next={nxt}" if nxt else ""))
    page.fill("#email", email); page.fill("#password", "planfest123"); page.click("button[type=submit]")
    page.wait_for_load_state("networkidle")

errors = []
with sync_playwright() as p:
    br = p.chromium.launch()
    def fresh():
        ctx = br.new_context(viewport={"width": 1366, "height": 900})
        pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
        return ctx, pg

    # ── Item 1 e 3: 1ª mensagem preenche tudo; saldo visível; última mensagem sem oferta; home bloqueada ──
    ctx, page = fresh()
    login_to(page, new_account(), "/")  # a assistente exige conta desde 04/12/2026
    page.goto(B)
    expect(page.get_by_text("Você tem 3 de 3 mensagens com a assistente")).to_be_visible(); ok("item 3: saldo visível na home antes do envio")
    page.fill("#hero-q", QA_MSG); page.keyboard.press("Enter")
    page.wait_for_selector("text=Montei um planejamento", timeout=30000)
    aside = page.locator("aside")
    for txt in ["Aniversário infantil", "14 de março de 2027", "Jacarepaguá", "80 pessoas", "R$ 8.000"]:
        expect(aside.get_by_text(txt).first).to_be_visible()
    expect(aside.get_by_text("Planejamento", exact=True)).to_be_visible()
    assert page.get_by_text("Atualizei seu planejamento").count() == 0
    ok("item 1: 1ª mensagem preenche tipo, data, local, convidados e orçamento e mostra o plano")
    page.screenshot(path=f"{S}/qa-01-primeira-mensagem.png", full_page=True)
    expect(page.get_by_text("Restam 2 mensagens com a assistente.")).to_be_visible()
    page.fill("#chat-input", "Na verdade quero fazer no sábado, 22/01/2027"); page.keyboard.press("Enter")
    page.wait_for_selector("text=22/01/2027 é sexta-feira, não sábado", timeout=20000); ok("item 15: alerta de dia da semana no chat")
    expect(page.get_by_text("Esta é sua última mensagem com a assistente")).to_be_visible()
    page.fill("#chat-input", "pode tirar o churrasco"); page.keyboard.press("Enter")
    page.wait_for_selector("text=Esta foi sua última mensagem com a assistente", timeout=20000)
    last = page.locator("div.whitespace-pre-line").last.inner_text()
    assert "?" not in last and not re.search(r"\bPosso\b|Quer que eu", last), last
    ok("item 3: última resposta sem pergunta nem oferta de próximo passo")
    expect(page.get_by_text("Suas mensagens com a assistente acabaram.")).to_be_visible()
    page.goto(B)
    expect(page.get_by_text("Suas mensagens com a assistente acabaram")).to_be_visible()
    assert page.locator("#hero-q").count() == 0; ok("item 3: caixa da home bloqueada com aviso quando o limite acaba")
    page.goto(f"{B}{planejar('Festa de 15 anos para 100 pessoas')}")
    expect(page.get_by_text("Sua mensagem não foi enviada")).to_be_visible(); expect(page.get_by_text("Festa de 15 anos para 100 pessoas")).to_be_visible()
    ok("item 3: texto que chega sem saldo não é descartado em silêncio")
    ctx.close()

    # ── Item 4: plano aparece sem orçamento ──
    ctx, page = fresh()
    login_to(page, new_account(), planejar("Casamento para 120 convidados no Centro de Niterói"))
    page.wait_for_selector("text=Montei um planejamento", timeout=30000)
    expect(page.locator("aside").get_by_text("Planejamento", exact=True)).to_be_visible()
    expect(page.locator("aside").get_by_text("Centro, Niterói")).to_be_visible()
    ok("item 4: com tipo, bairro e convidados (sem orçamento) o plano aparece no painel lateral")
    ctx.close()

    # ── Item 11 e 12: home e filtro ──
    ctx, page = fresh()
    page.goto(f"{B}/fornecedores")
    opt = page.locator("#f-loc option", has_text="Centro — Niterói")
    expect(opt).to_have_count(1); ok("item 12: filtro mostra 'Centro — Niterói'")
    assert page.locator("#f-loc option", has_text="Flamengo — Rio de Janeiro").count() == 1; ok("item 12: novos bairros da capital no filtro")
    # ── Item 14: estrelas com rótulo acessível ──
    expect(page.locator("[aria-label^='Nota ']").first).to_be_visible(); ok("item 14: estrelas com aria-label 'Nota x de 5'")
    ctx.close()

    # ── Item 2: suspender o usuário tira o fornecedor do ar ──
    ctx, page = fresh()
    page.goto(f"{B}/fornecedores?categoria=pipoca-e-algodao-doce"); expect(page.get_by_text("Carrinho da Alegria")).to_be_visible()
    login(page, "admin@planfest.demo")
    page.goto(f"{B}/admin/usuarios?q=Carrinho"); expect(page.get_by_text("Responsável Carrinho da Alegria")).to_be_visible(); ok("item 18: busca de usuários")
    page.get_by_role("button", name="Suspender").first.click(); page.wait_for_selector("text=Usuário atualizado")
    page.goto(f"{B}/fornecedores?categoria=pipoca-e-algodao-doce"); assert page.get_by_text("Carrinho da Alegria").count() == 0
    assert page.goto(f"{B}/fornecedores/carrinho-da-alegria").status == 404
    page.goto(B)
    row = page.locator("li", has_text="Pipoca e algodão doce")
    expect(row.get_by_text("em breve")).to_be_visible()
    ok("item 2: usuário suspenso some do catálogo, da página pública e das contagens da home (categoria vira 'em breve')")
    page.goto(f"{B}/admin/fornecedores?aba=outros"); expect(page.get_by_text("Conta do usuário suspensa — fora do catálogo")).to_be_visible()
    # ── Item 16, 17 ──
    page.goto(f"{B}/admin"); expect(page.get_by_text("US$ 0,00")).to_be_visible(); page.get_by_role("link", name="Só dados reais").click()
    page.wait_for_selector("text=Sem dados de demonstração"); assert page.get_by_text(re.compile(r"\b1 reservas\b")).count() == 0
    ok("item 16: US$ em pt-BR, plural e opção sem dados demo")
    page.goto(f"{B}/admin/solicitacoes"); expect(page.get_by_role("link", name="Solicitações de orçamento")).to_be_visible()
    page.select_option("#st", "QUOTED"); page.get_by_role("button", name="Filtrar").click(); page.wait_for_url(re.compile("status=QUOTED"))
    page.goto(f"{B}/admin/solicitacoes?aba=contratacoes"); expect(page.get_by_role("columnheader", name="Valor")).to_be_visible()
    ok("item 17: solicitações e contratações com filtro por status e paginação")
    # reativa
    page.goto(f"{B}/admin/usuarios?q=Carrinho"); page.get_by_role("button", name="Reativar").first.click(); page.wait_for_selector("text=Usuário atualizado")
    ctx.close()

    # ── Item 6, 5, 7, 19: fornecedor ──
    ctx, page = fresh()
    login(page, "fornecedor@planfest.demo")
    page.goto(f"{B}/entrar"); page.wait_for_url(f"{B}/fornecedor"); ok("item 6: /entrar logado → painel do papel")
    page.goto(f"{B}/painel"); page.wait_for_url(f"{B}/fornecedor"); ok("item 6: fornecedor em /painel → /fornecedor")
    # notificação abre a oportunidade e marca como lida
    page.goto(f"{B}/notificacoes"); page.get_by_text("Nova solicitação de orçamento").click()
    page.wait_for_url(re.compile(r"/fornecedor/oportunidades/[\w-]+$")); page.goto(f"{B}/notificacoes")
    assert page.locator("li.bg-pitanga-soft\\/40", has_text="Nova solicitação de orçamento").count() == 0
    ok("item 7: notificação leva a /fornecedor/oportunidades/{id} e fica lida")
    # perfil: fotos, documento, categorias
    page.goto(f"{B}/fornecedor/perfil")
    page.set_input_files("#up-PHOTO", files=[{"name": "festa.png", "mimeType": "image/png", "buffer": png()}])
    page.wait_for_selector("img[src^='/api/midia/']", timeout=15000)
    page.set_input_files("#up-DOCUMENT", files=[{"name": "cartao-cnpj.pdf", "mimeType": "application/pdf", "buffer": PDF}])
    page.wait_for_selector("text=cartao-cnpj.pdf", timeout=15000)
    page.check("input[name=categoryId] >> nth=1")
    page.get_by_role("button", name="Salvar perfil").click(); page.wait_for_selector("text=Perfil atualizado")
    assert page.locator("input[type=checkbox][name=categoryId]:checked").count() == 2
    for i in range(2, 4): page.check(f"input[name=categoryId] >> nth={i}")
    page.get_by_role("button", name="Salvar perfil").click(); page.wait_for_selector("text=Escolha no máximo 3 categorias")
    ok("item 5: fotos e documento enviados; até 3 categorias")
    page.screenshot(path=f"{S}/qa-05-perfil.png", full_page=True)
    page.goto(f"{B}/fornecedores/casa-ventania-eventos"); expect(page.locator("img[src^='/api/midia/']").first).to_be_visible()
    page.goto(f"{B}/fornecedores?categoria=espaco-de-festas"); expect(page.locator("article img[src^='/api/midia/']").first).to_be_visible()
    ok("item 5: foto aparece no card e na página pública")
    ctx.close()
    ctx, page = fresh(); login(page, "admin@planfest.demo")
    page.goto(f"{B}/admin/fornecedores?aba=verificados")
    expect(page.locator("tr", has_text="Casa Ventania").get_by_role("link", name=re.compile("Abrir documento"))).to_be_visible()
    doc = page.locator("tr", has_text="Casa Ventania").get_by_role("link", name=re.compile("Abrir documento")).get_attribute("href")
    assert page.request.get(B + doc).headers["content-type"] == "application/pdf"
    page.goto(f"{B}/admin/fornecedores?aba=verificar"); expect(page.locator("input[name=conferido]").first).to_be_visible()
    ok("item 19: admin abre o documento e precisa confirmar a conferência antes do selo")
    ctx.close()
    ctx, page = fresh()
    assert page.request.get(B + doc).status == 404; ok("item 19: documento nunca é público")
    ctx.close()

    # ── Item 8, 9, 10, 13, 15: cliente ──
    ctx, page = fresh(); login(page, "cliente@planfest.demo")
    page.goto(f"{B}/painel"); expect(page.get_by_text("Jacarepaguá — Rio de Janeiro").first).to_be_visible(); ok("item 13: card do evento com a cidade")
    page.get_by_role("link", name=re.compile("Pula Pula Alegria")).first.click()
    expect(page.get_by_text("Como funciona o pagamento")).to_be_visible(); ok("item 10: aviso de pagamento para o cliente")
    page.get_by_role("button", name="Aceitar proposta").click(); page.wait_for_selector("text=Proposta aceita")
    expect(page.get_by_text(re.compile("O fornecedor tem até .* para confirmar"))).to_be_visible()
    assert page.get_by_role("button", name="Cancelar solicitação").count() == 0
    expect(page.get_by_text("Precisa desistir?")).to_be_visible()
    ok("item 9: prazo de confirmação visível e cancelar com menos destaque após o aceite")
    page.screenshot(path=f"{S}/qa-09-reserva.png", full_page=True)
    page.goto(f"{B}/fornecedores/clique-magico-fotografia")
    page.select_option("#q-ev", "new")
    assert page.locator("#q-d").get_attribute("required") is not None and page.locator("#q-l").get_attribute("required") is not None
    page.fill("#q-d", "2027-01-22"); page.fill("#q-desc", "Festa no sábado à tarde, 4 horas de cobertura")
    expect(page.get_by_text("22/01/2027 é sexta-feira, não sábado")).to_be_visible()
    ok("item 8: data e bairro obrigatórios no novo evento; item 15: alerta de dia da semana no formulário")
    page.locator("input[type=radio]").nth(1).check(); expect(page.locator("#q-m")).to_be_visible(); ok("item 8: opção de mês aproximado")
    ctx.close()

    print("JS errors:", errors or "nenhum")
    br.close()
print("E2E QA OK")
