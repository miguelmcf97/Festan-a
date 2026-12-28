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

    # ── 4) Página do evento (20/12: link único + aprovação, comprovante, vídeos, modelos) ──
    import struct, zlib
    def png(w=40, h=30, rgb=(168, 135, 91)):
        raw = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))
        chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
        return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")

    host = new_account("anfitriao")
    h, hp = ctx()
    login_to(hp, host, "/painel/paginas")
    hp.fill("#st", "Casamento de Ana e Pedro"); hp.select_option("#sm", "casamento")
    hp.get_by_role("button", name="Criar página").click()
    hp.wait_for_url(re.compile(r"/painel/paginas/[^/?]+\?aba=pagina"))
    site_id = re.search(r"/painel/paginas/([^/?]+)", hp.url).group(1)
    assert sql(f"select template || ':' || theme from event_sites where id = '{site_id}'") == "casamento:marfim"; ok("página criada com o modelo de casamento (paleta marfim)")
    # fotos sempre à vista: primeira coisa da aba Página, no Painel e aviso na prévia
    assert hp.locator("h2").first.inner_text() == "Fotos da página" and hp.get_by_text("Adicionar fotos").is_visible()
    assert hp.get_by_text(re.compile("vídeo", re.I)).count() == 0
    hp.goto(f"{B}/painel/paginas/{site_id}"); expect(hp.get_by_role("heading", name="Fotos da página")).to_be_visible()
    hp.goto(f"{B}/painel/paginas/{site_id}/previa"); expect(hp.get_by_text("Sua página ainda não tem fotos.", exact=False)).to_be_visible()
    hp.get_by_role("link", name="Adicionar fotos").click(); hp.wait_for_url(re.compile(r"aba=pagina")); expect(hp.get_by_text("Adicionar fotos")).to_be_visible()
    ok("fotos sempre à vista: topo da aba Página, Painel e aviso na prévia; nenhum campo de vídeo")
    hp.get_by_role("button", name="Publicar página").click(); hp.wait_for_url(re.compile("erro="))
    expect(hp.get_by_text(re.compile("Para publicar, falta: data, local"))).to_be_visible(); ok("publicar exige data e local")
    hp.goto(f"{B}/painel/paginas/{site_id}?aba=pagina")
    hp.locator("label:has(input[name=theme][value=salvia])").click()
    hp.fill("#ho", "Ana & Pedro"); hp.fill("#da", "2027-05-22"); hp.fill("#hr", "16:00")
    hp.fill("#vn", "Casa Jardim"); hp.fill("#va", "Estrada das Furnas, 100 - Alto da Boa Vista, Rio de Janeiro")
    hp.fill("#hi", "Nos conhecemos na faculdade e, dez anos depois, vamos dizer sim!")
    hp.fill("#pg", "16:00 Cerimônia\n17:30 Coquetel\n19:00 Jantar e festa")
    hp.get_by_role("button", name="Salvar página").click(); hp.wait_for_url(re.compile("ok="))
    assert sql(f"select theme from event_sites where id = '{site_id}'") == "salvia"; ok("paleta sálvia e programação salvas")
    hp.set_input_files("[data-testid=site-photos]", files=[{"name": "capa.png", "mimeType": "image/png", "buffer": png()}, {"name": "f2.png", "mimeType": "image/png", "buffer": png(rgb=(111, 132, 97))}])
    expect(hp.locator("img[src^='/api/paginas/midia/']")).to_have_count(2, timeout=20000); ok("2 fotos enviadas (capa + galeria)")

    hp.goto(f"{B}/painel/paginas/{site_id}?aba=presentes")
    hp.fill("#gn", "Jantar da lua de mel"); hp.fill("#ga", "150"); hp.get_by_role("button", name="Adicionar").click(); hp.wait_for_url(re.compile("ok="))
    hp.fill("#pk", "chave errada"); hp.fill("#pn", "Ana Souza"); hp.fill("#pc", "Rio de Janeiro"); hp.get_by_role("button", name="Salvar presentes").click()
    expect(hp.get_by_text(re.compile("Chave Pix inválida"))).to_be_visible()
    assert hp.locator("#pn").input_value() == "Ana Souza"; ok("chave Pix inválida recusada sem perder o que foi digitado")
    hp.fill("#pk", "ana@exemplo.com.br"); hp.get_by_role("button", name="Salvar presentes").click(); hp.wait_for_url(re.compile("ok="))

    invite = sql(f"select invite_token from event_sites where id = '{site_id}'")
    g = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page(); g.on("pageerror", lambda e: errors.append(str(e)))
    g.goto(f"{B}/convite/{invite}"); expect(g.get_by_text("Convite indisponível")).to_be_visible(); ok("rascunho: link da festa não abre")
    hp.goto(f"{B}/painel/paginas/{site_id}")
    hp.get_by_role("button", name="Publicar página").click(); hp.wait_for_url(re.compile("ok="))
    expect(hp.get_by_alt_text("QR Code do link do convite")).to_be_visible(); ok("página publicada; painel mostra o link único com QR Code")
    hp.screenshot(path=f"{S}/anfitriao-painel.png", full_page=True)

    # convidada pelo link da festa (celular)
    resp = g.goto(f"{B}/convite/{invite}")
    assert resp.headers.get("x-robots-tag", "").startswith("noindex") and resp.headers.get("referrer-policy") == "no-referrer"
    assert "youtube" not in resp.headers.get("content-security-policy", "")
    expect(g.get_by_role("heading", name="Ana & Pedro", level=1)).to_be_visible()
    expect(g.get_by_text("Vamos nos casar")).to_be_visible()
    assert g.evaluate("getComputedStyle(document.querySelector('h1')).fontFamily").startswith('"Great Vibes"'), "nomes em letra cursiva"
    assert g.locator("iframe").count() == 0
    expect(g.get_by_text("Coquetel")).to_be_visible()
    assert g.locator("nav[aria-label='Navegação principal']").count() == 0; ok("convite: modelo casamento (cursiva), programação, sem vídeos, sem barra do app, sem indexação")
    r = g.request.get(f"{B}" + g.locator("header img").first.get_attribute("src")); assert r.status == 200
    r = g.request.get(f"{B}" + g.locator("header img").first.get_attribute("src").split("?")[0]); assert r.status == 404; ok("foto abre com o link da festa e não sem ele")
    g.screenshot(path=f"{S}/convite-casamento-mobile.png", full_page=True)
    g.fill("input[name=name]", "Carla Mendes")
    g.get_by_text("Vou, com certeza!").click()
    g.evaluate("() => { const s = document.querySelector('select[name=companions]'); const o = document.createElement('option'); o.value = '9'; s.appendChild(o); s.value = '9'; }")
    g.fill("input[name=companionNames]", "Rui (marido), Bia (filha)")
    g.fill("textarea[name=message]", "Parabéns, Ana e Pedro!")
    g.get_by_role("button", name="Enviar resposta").click()
    expect(g.get_by_text("Recebemos sua resposta! Os anfitriões vão confirmar sua presença.")).to_be_visible()
    row = sql(f"select rsvp || ':' || approval || ':' || companions || ':' || via_link from event_guests where site_id = '{site_id}' and name = 'Carla Mendes'")
    assert row == "YES:PENDING:4:true", row; ok("resposta pelo link: aguardando aprovação, acompanhantes limitados ao máximo da página (9 → 4)")
    g.reload(); expect(g.get_by_text("Agora é só aguardar a confirmação dos anfitriões.")).to_be_visible(); ok("convidada volta reconhecida (cookie) e vê que aguarda aprovação")
    assert sql(f"select count(*) from notifications n join users u on u.id = n.user_id where u.email = '{host}' and n.type = 'SITE_RSVP'") == "1"; ok("anfitrião é notificado da resposta")
    # outra pessoa recusa; robô (campo-isca) é ignorado
    g2 = br.new_context().new_page(); g2.goto(f"{B}/convite/{invite}")
    g2.fill("input[name=name]", "Jorge Lima"); g2.get_by_text("Não vou conseguir").click(); g2.get_by_role("button", name="Enviar resposta").click()
    expect(g2.get_by_text("Resposta enviada. Obrigado por avisar.")).to_be_visible()
    g3 = br.new_context().new_page(); g3.goto(f"{B}/convite/{invite}")
    g3.fill("input[name=name]", "Robô"); g3.evaluate("document.querySelector('input[name=website]').value='spam'"); g3.get_by_text("Vou, com certeza!").click(); g3.get_by_role("button", name="Enviar resposta").click(); g3.wait_for_timeout(800)
    assert sql(f"select count(*) from event_guests where site_id = '{site_id}'") == "2"; ok("recusa registrada; envio de robô ignorado")

    # anfitrião aprova com menos acompanhantes
    hp.goto(f"{B}/painel/paginas/{site_id}?aba=convidados")
    expect(hp.get_by_text("“Parabéns, Ana e Pedro!”")).to_be_visible()
    hp.select_option("select[name=companions]", "1"); hp.get_by_role("button", name="Aprovar presença").click(); hp.wait_for_url(re.compile("ok="))
    assert sql(f"select approval || ':' || companions from event_guests where name = 'Carla Mendes' and site_id = '{site_id}'") == "APPROVED:1"
    expect(hp.get_by_role("heading", name=re.compile("2 pessoas confirmadas"))).to_be_visible(); ok("anfitrião aprova com 1 acompanhante (2 pessoas confirmadas)")
    hp.screenshot(path=f"{S}/anfitriao-convidados.png", full_page=True)
    g.reload(); expect(g.get_by_text("Presença confirmada, Carla!")).to_be_visible(); ok("convidada vê a presença confirmada")

    # presente com comprovante
    g.get_by_role("button", name="Presentear").first.click()
    expect(g.get_by_alt_text("QR Code do Pix")).to_be_visible()
    assert g.get_by_role("button", name="Enviar presente com comprovante").is_disabled(); ok("sem comprovante não envia")
    g.set_input_files("#receipt", files=[{"name": "comprovante.png", "mimeType": "image/png", "buffer": png(60, 90, (240, 240, 240))}])
    g.fill("textarea[name=message]", "Com carinho!")
    g.screenshot(path=f"{S}/convite-pix-mobile.png")
    g.get_by_role("button", name="Enviar presente com comprovante").click()
    expect(g.get_by_text("Obrigado! Os anfitriões recebem o seu presente com o comprovante.")).to_be_visible()
    assert sql(f"select c.amount || ':' || c.status || ':' || r.content_type from gift_contributions c join contribution_receipts r on r.contribution_id = c.id where c.site_id = '{site_id}'") in ("15000:DECLARED:image/jpeg", "15000:DECLARED:image/png"); ok("presente de R$ 150 enviado com comprovante")
    r = g.request.post(f"{B}/api/convite/presente", multipart={"token": invite, "siteId": site_id, "amount": "50", "guestName": "Sem anexo"}, headers={"Origin": B})
    assert r.status == 400 and "comprovante" in r.json()["error"]
    r = g.request.post(f"{B}/api/convite/presente", multipart={"token": invite, "siteId": site_id, "amount": "50", "guestName": "Falso", "file": {"name": "x.png", "mimeType": "image/png", "buffer": b"<html>nao e imagem</html>"}}, headers={"Origin": B})
    assert r.status == 415; ok("API recusa presente sem comprovante ou com arquivo que não é imagem/PDF")

    hp.goto(f"{B}/painel/paginas/{site_id}?aba=presentes")
    expect(hp.locator("text=/em 1 presente/")).to_be_visible()
    rec = hp.get_by_role("link", name=re.compile("Ver comprovante")).get_attribute("href")
    r = hp.request.get(f"{B}{rec}"); assert r.status == 200 and r.headers["content-type"].startswith("image/") and "sandbox" in r.headers.get("content-security-policy", "")
    hp.screenshot(path=f"{S}/anfitriao-presentes.png", full_page=True)
    hp.get_by_role("button", name="Não recebi").click(); hp.wait_for_url(re.compile("ok="))
    assert sql(f"select status from gift_contributions where site_id = '{site_id}'") == "CANCELLED"
    hp.get_by_role("button", name="Desfazer").click(); hp.wait_for_url(re.compile("ok="))
    ok("anfitrião vê o comprovante e pode marcar Não recebi/desfazer")
    assert sql("select count(*) from transactions") == "0"; ok("nada gravado em transactions")

    # outro cliente não vê comprovante nem página
    o, op = ctx()
    login_to(op, "cliente@planfest.demo", f"/painel/paginas/{site_id}")
    assert op.locator("text=Casamento de Ana e Pedro").count() == 0
    assert op.request.get(f"{B}{rec}").status == 404; ok("outro cliente não acessa a página nem o comprovante")

    # trocar o link da festa: o antigo para; o link pessoal da Carla continua
    personal = sql(f"select token from event_guests where name = 'Carla Mendes' and site_id = '{site_id}'")
    hp.goto(f"{B}/painel/paginas/{site_id}?aba=convidados")
    hp.get_by_role("button", name="Trocar link do convite").click(); hp.wait_for_url(re.compile("ok="))
    g2.goto(f"{B}/convite/{invite}"); expect(g2.get_by_text("Convite indisponível")).to_be_visible()
    g2.goto(f"{B}/convite/{personal}"); expect(g2.get_by_text("Presença confirmada, Carla!")).to_be_visible(); ok("trocar o link desativa o antigo; o link pessoal continua")

    # outro modelo: festa infantil
    hp.goto(f"{B}/painel/paginas/{site_id}?aba=pagina")
    hp.locator("label:has(input[name=template][value=infantil])").click(); hp.get_by_role("button", name="Salvar página").click(); hp.wait_for_url(re.compile("ok="))
    assert sql(f"select template || ':' || theme from event_sites where id = '{site_id}'") == "infantil:arcoiris"
    g2.goto(f"{B}/convite/{personal}"); expect(g2.get_by_text("Vem brincar com a gente?")).to_be_visible()
    assert "Fredoka" in g2.evaluate("getComputedStyle(document.querySelector('h1')).fontFamily")
    g2.set_viewport_size({"width": 390, "height": 844}); g2.screenshot(path=f"{S}/convite-infantil-mobile.png", full_page=True); ok("troca para modelo infantil (Fredoka, paleta arco-íris)")

    hp.goto(f"{B}/painel/paginas/{site_id}")
    hp.get_by_role("button", name="Voltar para rascunho").click(); hp.wait_for_url(re.compile("ok="))
    g2.goto(f"{B}/convite/{personal}"); expect(g2.get_by_text("Convite indisponível")).to_be_visible(); ok("voltar para rascunho fecha os links")

    r = hp.request.get(f"{B}/api/conta/exportar"); data = r.json()
    pg0 = data["paginas_de_evento"][0]
    assert pg0["title"] == "Casamento de Ana e Pedro" and "token" not in pg0["guests"][0] and pg0["contributions"][0]["receipt"]["contentType"].startswith("image/") and "bytes" not in pg0["contributions"][0]["receipt"]
    ok("exportação de dados inclui página, respostas e comprovante (sem tokens e sem bytes)")

    br.close()

print("JS errors:", errors or "nenhum")
if errors: sys.exit(1)
print("E2E 19/12 OK")
