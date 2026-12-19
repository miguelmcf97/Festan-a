"""E2E 19/12/2026: conversa admin ↔ fornecedor, CEP + cidades atendidas, página do evento (convites, presença, Pix).
Servidor: MAIL_OUTBOX_DIR=/tmp/planfest-outbox CEP_LOOKUP=off npm start, seed recém-rodado."""
import re, sys, time
from playwright.sync_api import sync_playwright, expect
from e2e_helpers import B, login_to, new_account, sql

S = "/home/claude/shots"
errors = []
ok = lambda m: print("✓", m)


with sync_playwright() as p:
    br = p.chromium.launch()

    def ctx(mobile=False):
        c = br.new_context(viewport={"width": 390, "height": 844} if mobile else {"width": 1366, "height": 900}, is_mobile=mobile, has_touch=mobile)
        pg = c.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        return c, pg

    # ── 1) Fornecedor antigo sem CEP/cidades é levado a completar; continua no catálogo ──
    sql("delete from provider_coverage where provider_id = (select p.id from providers p join users u on u.id = p.owner_id where u.email = 'fornecedor@planfest.demo')")
    sql("update providers set cep = null where owner_id = (select id from users where email = 'fornecedor@planfest.demo')")
    c, pg = ctx()
    login_to(pg, "fornecedor@planfest.demo", "/fornecedor")
    pg.wait_for_url(re.compile(r"/fornecedor/perfil\?completar=1"))
    expect(pg.get_by_text("Complete seu cadastro para continuar.")).to_be_visible()
    ok("fornecedor sem CEP/cidades é levado a completar o perfil")
    slug = sql("select slug from providers where owner_id = (select id from users where email = 'fornecedor@planfest.demo')")
    r = pg.request.get(f"{B}/fornecedores/{slug}")
    assert r.status == 200; ok("perfil continua no catálogo enquanto isso")

    # CEP fora do ar (CEP_LOOKUP=off): preenchimento manual; cidades pelo atalho
    pg.fill("#cep", "24220-031")
    expect(pg.get_by_text(re.compile("Não encontramos este CEP"))).to_be_visible()
    pg.fill("#addr", "Rua Gavião Peixoto"); pg.fill("#addrn", "100")
    pg.get_by_role("button", name=re.compile(r"Região Metropolitana do Rio")).click()
    expect(pg.get_by_text("22 cidades marcadas")).to_be_visible()
    pg.screenshot(path=f"{S}/forn-completar.png", full_page=True)
    pg.get_by_role("button", name="Salvar perfil").click()
    pg.wait_for_url(re.compile(r"ok="))
    assert sql("select cep from providers where owner_id = (select id from users where email = 'fornecedor@planfest.demo')") == "24220031"
    assert sql("select count(*) from provider_coverage where provider_id = (select id from providers where owner_id = (select id from users where email = 'fornecedor@planfest.demo'))") == "22"
    pg.goto(f"{B}/fornecedor"); expect(pg).to_have_url(f"{B}/fornecedor"); ok("CEP (manual) + 22 cidades salvos; painel volta a abrir")
    pg.goto(f"{B}/fornecedores/{slug}"); expect(pg.get_by_text(re.compile(r"atende .* e mais 19 cidades"))).to_be_visible()
    assert "24220" not in pg.content() and "Gavião Peixoto" not in pg.content(); ok("perfil público mostra cidades e esconde rua/CEP")
    r = pg.request.get(f"{B}/api/cep?cep=123"); assert r.status == 400; ok("/api/cep valida o formato")

    # ── 2) Busca usa as cidades atendidas (Petrópolis está na RM; Cabo Frio não) ──
    in_rm = sql(f"select count(*) from provider_coverage pc join providers p on p.id = pc.provider_id where p.slug = '{slug}' and pc.city = 'Cabo Frio'")
    assert in_rm == "0"; ok("cobertura salva sem cidades fora da escolha")

    # ── 3) Admin ↔ fornecedor ──
    a, ap = ctx()
    login_to(ap, "admin@planfest.demo", "/admin/fornecedores?aba=aprovar")
    ap.get_by_role("link", name=re.compile(r"Mensagem: Jorge Som e Luz")).click()
    ap.wait_for_url(re.compile(r"/admin/mensagens/"))
    body = ap.locator("#thread-body")
    assert "Endereço da base com CEP" in body.input_value() and "Cidades que você atende" in body.input_value(); ok("admin: texto pronto com o que falta (CEP, cidades…)")
    ap.screenshot(path=f"{S}/admin-conversa.png", full_page=True)
    ap.get_by_role("button", name="Enviar mensagem").click(); ap.wait_for_url(re.compile(r"ok="))
    expect(ap.get_by_text("Mensagem enviada. O fornecedor foi avisado.")).to_be_visible()
    import glob, json
    mails = [json.load(open(f)) for f in glob.glob("/tmp/planfest-outbox/*.json")]
    assert any(m["to"] == "pendente@planfest.demo" and m["subject"] == "Nova mensagem da equipe Planfest" and "Endereço" not in m["text"] for m in mails); ok("fornecedor recebe e-mail de aviso (sem o conteúdo)")

    j, jp = ctx(mobile=True)
    login_to(jp, "pendente@planfest.demo", "/fornecedor/mensagens")
    expect(jp.get_by_text("Para concluir a análise do seu cadastro")).to_be_visible()
    jp.fill("#thread-body", "Oi! Vou completar hoje. O documento pode ser o cartão CNPJ?")
    jp.get_by_role("button", name="Enviar mensagem").click(); jp.wait_for_url(re.compile(r"ok="))
    jp.screenshot(path=f"{S}/forn-conversa-mobile.png", full_page=True)
    ok("fornecedor lê e responde no celular")
    ap.goto(f"{B}/admin/mensagens")
    expect(ap.get_by_text("1 nova")).to_be_visible()
    expect(ap.get_by_role("link", name=re.compile(r"^Mensagens\s*1"))).to_be_visible(); ok("admin vê contador de conversa nova")
    ap.get_by_role("link", name=re.compile("Jorge Som e Luz")).click()
    ap.wait_for_url(re.compile(r"/admin/mensagens/.+")); expect(ap.get_by_text("Oi! Vou completar hoje.", exact=False)).to_be_visible()
    ap.goto(f"{B}/admin/mensagens"); assert ap.get_by_text("1 nova").count() == 0; ok("abrir a conversa marca como lida")
    # outro fornecedor não lê a conversa do Jorge (só a dele)
    r = jp.request.get(f"{B}/admin/mensagens"); assert "/admin/" not in r.url and "Mensagens com fornecedores" not in r.text(); ok("fornecedor não acessa a caixa do admin")

    # ── 4) Página do evento ──
    host = new_account("anfitriao")
    h, hp = ctx()
    login_to(hp, host, "/painel/paginas")
    hp.fill("#st", "Aniversário de 6 anos da Lara"); hp.get_by_role("button", name="Criar página").click()
    hp.wait_for_url(re.compile(r"/painel/paginas/[^/?]+\?aba=pagina"))
    site_id = re.search(r"/painel/paginas/([^/?]+)", hp.url).group(1)
    # publicar sem data/local → recusa
    hp.get_by_role("button", name="Publicar página").click(); hp.wait_for_url(re.compile("erro="))
    expect(hp.get_by_text(re.compile("Para publicar, falta: data, local"))).to_be_visible(); ok("publicar exige data e local")
    hp.goto(f"{B}/painel/paginas/{site_id}?aba=pagina")
    hp.fill("#ho", "Marina e Rafael"); hp.fill("#da", "2027-03-14"); hp.fill("#hr", "16:00")
    hp.fill("#vn", "Salão Arco-Íris"); hp.fill("#va", "Rua das Flores, 10 - Tijuca, Rio de Janeiro")
    hp.fill("#rd", "2027-03-07"); hp.fill("#hi", "A Lara vai fazer 6 anos e quer festejar com quem ama!")
    hp.locator("label:has(input[value=folha])").click()
    hp.get_by_role("button", name="Salvar página").click(); hp.wait_for_url(re.compile("ok="))
    # foto (PNG mínimo válido gerado em memória)
    import struct, zlib
    def png(w=40, h=30, rgb=(15, 138, 104)):
        raw = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))
        chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
        return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
    hp.set_input_files("#site-photos", files=[{"name": "capa.png", "mimeType": "image/png", "buffer": png()}])
    hp.wait_for_selector("img[src^='/api/paginas/midia/']", timeout=15000); ok("página preenchida (tema, data, local, história) e foto enviada")

    # presentes: chave inválida recusada; depois válida
    hp.goto(f"{B}/painel/paginas/{site_id}?aba=presentes")
    hp.fill("#gn", "Bolo da festa"); hp.fill("#ga", "150"); hp.get_by_role("button", name="Adicionar").click(); hp.wait_for_url(re.compile("ok="))
    hp.fill("#pk", "chave errada"); hp.fill("#pn", "Marina Souza"); hp.fill("#pc", "Rio de Janeiro"); hp.get_by_role("button", name="Salvar presentes").click()
    expect(hp.get_by_text(re.compile("Chave Pix inválida"))).to_be_visible()
    assert hp.locator("#pn").input_value() == "Marina Souza"; ok("chave Pix inválida recusada sem perder o que foi digitado")
    hp.fill("#pk", "marina@exemplo.com.br"); hp.get_by_role("button", name="Salvar presentes").click(); hp.wait_for_url(re.compile("ok="))

    # convidados
    hp.goto(f"{B}/painel/paginas/{site_id}?aba=convidados")
    hp.fill("#gl", "Ana Souza; 1; Amigos\nFamília Lima; 3; Família\nCarlos")
    hp.get_by_role("button", name="Criar convites").click(); hp.wait_for_url(re.compile("ok="))
    expect(hp.get_by_text("3 convites criados.")).to_be_visible()
    expect(hp.get_by_text(re.compile("Publique a página antes de enviar os links"))).to_be_visible()
    token = sql(f"select token from event_guests where site_id = '{site_id}' and name = 'Família Lima'")
    g = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page(); g.on("pageerror", lambda e: errors.append(str(e)))
    g.goto(f"{B}/convite/{token}"); expect(g.get_by_text("Convite indisponível")).to_be_visible(); ok("rascunho: link do convidado não abre")
    hp.goto(f"{B}/painel/paginas/{site_id}")
    hp.get_by_role("button", name="Publicar página").click(); hp.wait_for_url(re.compile("ok="))
    expect(hp.get_by_text("Página publicada.", exact=False)).to_be_visible(); ok("página publicada")

    # convidado no celular: abre, confirma com acompanhantes e mensagem
    resp = g.goto(f"{B}/convite/{token}")
    assert resp.headers.get("x-robots-tag", "").startswith("noindex") and resp.headers.get("referrer-policy") == "no-referrer"
    expect(g.get_by_role("heading", name="Aniversário de 6 anos da Lara")).to_be_visible()
    expect(g.get_by_text("Família, você está convidado(a)!")).to_be_visible()
    assert g.locator("nav[aria-label='Navegação principal']").count() == 0; ok("convite abre sozinho (sem barra do app), sem indexação e sem referer")
    r = g.request.get(f"{B}" + g.locator("header img").first.get_attribute("src")); assert r.status == 200
    r = g.request.get(f"{B}" + g.locator("header img").first.get_attribute("src").split("?")[0]); assert r.status == 404; ok("foto só abre com o token do convite")
    g.screenshot(path=f"{S}/convite-mobile.png", full_page=True)
    g.get_by_text("Vou, com certeza!").click()
    g.select_option("select[name=companions]", "2"); g.fill("input[name=companionNames]", "Pedro e Bia")
    g.fill("textarea[name=message]", "Parabéns, Lara! Vamos todos!")
    g.get_by_role("button", name="Enviar resposta").click()
    expect(g.get_by_text("Presença confirmada! Os anfitriões já sabem.")).to_be_visible()
    assert sql(f"select rsvp || ':' || companions from event_guests where token = '{token}'") == "YES:2"; ok("presença confirmada com 2 acompanhantes e mensagem")
    # acompanhantes acima do limite são cortados no servidor
    g.reload()
    g.evaluate("() => { const s = document.querySelector('select[name=companions]'); const o = document.createElement('option'); o.value = '9'; s.appendChild(o); s.value = '9'; }")
    g.get_by_role("button", name="Atualizar resposta").click(); expect(g.get_by_text("Presença confirmada! Os anfitriões já sabem.")).to_be_visible(); g.wait_for_timeout(300)
    assert sql(f"select companions from event_guests where token = '{token}'") == "3"; ok("acompanhantes limitados ao convite (9 → 3)")

    # presente via Pix
    g.get_by_role("button", name="Presentear").first.click()
    expect(g.get_by_role("dialog")).to_be_visible()
    expect(g.get_by_alt_text("QR Code do Pix")).to_be_visible()
    g.get_by_role("button", name="Copiar código Pix").click()
    g.screenshot(path=f"{S}/convite-pix-mobile.png")
    g.fill("textarea[name=message]", "Com carinho!")
    g.get_by_role("button", name="Já fiz o Pix").click()
    expect(g.get_by_text("Obrigado! Os anfitriões vão receber o seu carinho.")).to_be_visible()
    assert sql(f"select amount || ':' || status from gift_contributions where site_id = '{site_id}'") == "15000:DECLARED"; ok("convidado vê QR/Pix copia e cola e informa o presente (R$ 150, a conferir)")

    # painel do anfitrião: pessoas, mensagens, presentes; confirma recebimento
    hp.goto(f"{B}/painel/paginas/{site_id}")
    expect(hp.get_by_text("“Parabéns, Lara! Vamos todos!”")).to_be_visible()
    stats = hp.locator("ul.grid li").all_inner_texts()
    assert any("4" in s and "Pessoas confirmadas" in s for s in stats), stats
    assert any("1/3" in s for s in stats), stats; ok("painel: 1/3 convites abertos, 4 pessoas, mensagem e presente a conferir")
    hp.screenshot(path=f"{S}/anfitriao-painel.png", full_page=True)
    hp.goto(f"{B}/painel/paginas/{site_id}?aba=presentes")
    hp.get_by_role("button", name="Recebi", exact=True).click(); hp.wait_for_url(re.compile("ok="))
    expect(hp.get_by_text(re.compile(r"R\$\s?150\s+confirmados"))).to_be_visible(); ok("anfitrião confirma o recebimento (R$ 150 confirmados)")
    assert sql("select count(*) from transactions") == "0"; ok("nada gravado em transactions")

    # segurança: outro cliente não abre a página nem as fotos; voltar para rascunho fecha o link
    o, op = ctx()
    login_to(op, "cliente@planfest.demo", f"/painel/paginas/{site_id}")
    assert op.locator("text=Aniversário de 6 anos da Lara").count() == 0; ok("outro cliente não acessa a página")
    hp.goto(f"{B}/painel/paginas/{site_id}")
    hp.get_by_role("button", name="Voltar para rascunho").click(); hp.wait_for_url(re.compile("ok="))
    g.goto(f"{B}/convite/{token}"); expect(g.get_by_text("Convite indisponível")).to_be_visible(); ok("voltar para rascunho fecha os links")

    # exportação LGPD inclui a página
    r = hp.request.get(f"{B}/api/conta/exportar"); data = r.json()
    assert data["paginas_de_evento"][0]["title"] == "Aniversário de 6 anos da Lara" and "token" not in data["paginas_de_evento"][0]["guests"][0]; ok("exportação de dados inclui a página (sem os tokens)")

    br.close()

print("JS errors:", errors or "nenhum")
if errors: sys.exit(1)
print("E2E 19/12 OK")
