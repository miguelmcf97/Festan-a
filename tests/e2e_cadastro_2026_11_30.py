# E2E: cadastro do fornecedor com fotos, bairro/cidade livres e formulários que não perdem dados (30/11/2026).
# Requer: servidor em http://localhost:3000, seed recém-rodado e GEOCODER=off (sem rede externa).
import random, re, struct, zlib
from playwright.sync_api import sync_playwright, expect

B = "http://localhost:3000"
S = "/home/claude/shots"
ok = lambda m: print("✓", m)

def png(rgb):
    w, h = 80, 60
    raw = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))
    c = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return b"\x89PNG\r\n\x1a\n" + c(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + c(b"IDAT", zlib.compress(raw)) + c(b"IEND", b"")

def cnpj():
    n = [random.randint(0, 9) for _ in range(8)] + [0, 0, 0, 1]
    for w in ([5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]):
        r = sum(a * b for a, b in zip(n, w)) % 11
        n.append(0 if r < 2 else 11 - r)
    return "".join(map(str, n))

PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"
errors = []

def signup(page, *, email, trade, city, hood, doc, photos=2, with_doc=True):
    page.goto(f"{B}/seja-fornecedor")
    page.fill("#rn", "Teste Cadastro"); page.fill("#em", email); page.fill("#pw", "senha-forte-123"); page.fill("#ph", "(21) 98888-7777")
    page.fill("#tn", trade); page.fill("#dc", doc)
    page.fill("#ds", "Fazemos decoração completa para festas infantis e casamentos, com montagem e desmontagem.")
    page.check("input[name=categoryId] >> nth=0")
    # endereço com CEP e cidades atendidas (obrigatórios desde 19/12/2026; CEP_LOOKUP=off → preenchimento manual)
    page.fill("#cep", "24220-031"); page.fill("#addr", "Rua Teste"); page.fill("#addrn", "10")
    page.get_by_role("button", name=re.compile(r"Região Metropolitana do Rio")).click()
    page.get_by_label("Município (RJ)", exact=True).fill(city); page.get_by_label("Bairro", exact=True).fill(hood)
    if photos:
        page.set_input_files("#signup-photos", files=[{"name": f"f{i}.png", "mimeType": "image/png", "buffer": png((200, 40 * i, 80))} for i in range(photos)])
    if with_doc:
        page.set_input_files("#signup-doc", files=[{"name": "cartao-cnpj.pdf", "mimeType": "application/pdf", "buffer": PDF}])
    page.check("input[name=consent]")

with sync_playwright() as p:
    br = p.chromium.launch()
    def fresh():
        ctx = br.new_context(viewport={"width": 1280, "height": 900}); pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e))); return ctx, pg

    # ── 1) erros não apagam o que foi preenchido ──
    ctx, page = fresh()
    signup(page, email=f"forn{random.randint(1000,9999)}@teste.com", trade="Ateliê Flor de Lis", city="Cidade Inventada - RJ", hood="Icaraí", doc="11111111111111")
    page.get_by_role("button", name="Enviar cadastro para análise").click()
    page.wait_for_selector("text=Revise os campos destacados")
    expect(page.get_by_text("Documento inválido")).to_be_visible()
    for sel, val in [("#rn", "Teste Cadastro"), ("#tn", "Ateliê Flor de Lis"), ("#ph", "(21) 98888-7777"), ("#pw", "senha-forte-123")]:
        assert page.input_value(sel) == val, sel
    assert page.input_value("#ds").startswith("Fazemos decoração")
    assert page.is_checked("input[name=categoryId] >> nth=0") and page.is_checked("input[name=consent]")
    assert page.get_by_label("Município (RJ)", exact=True).input_value() == "Cidade Inventada - RJ"
    assert page.locator("img[alt^='Foto 1 escolhida']").count() == 1 and page.get_by_text("cartao-cnpj.pdf").count() == 1
    ok("cadastro com erro mantém todos os dados, fotos e documento escolhidos")
    page.fill("#dc", cnpj()); page.get_by_role("button", name="Enviar cadastro para análise").click()
    page.wait_for_selector("text=Não encontramos o município")
    assert page.input_value("#tn") == "Ateliê Flor de Lis"; ok("cidade inexistente é recusada com explicação, sem perder dados")
    page.screenshot(path=f"{S}/cad-01-erro.png", full_page=True)

    # ── 2) cidade com sugestões de todo o Brasil; bairro livre ──
    city = page.get_by_label("Município (RJ)", exact=True); city.fill(""); city.type("niter", delay=30)
    page.wait_for_function("() => [...document.querySelectorAll('datalist option')].some(o => o.value === 'Niterói')", timeout=5000)
    ok("sugestão de município do RJ enquanto digita ('niter' → Niterói)")
    city.fill("Niterói"); page.get_by_label("Bairro", exact=True).fill("icaraí")
    page.get_by_role("button", name="Enviar cadastro para análise").click()
    page.wait_for_url(re.compile(r"/(fornecedor|confirmar-email)"), timeout=30000)
    if "/confirmar-email" in page.url:  # com envio de e-mail configurado, confirma direto no banco
        from e2e_helpers import sql
        sql("update users set email_verified_at = now() where email_verified_at is null and role = 'PROVIDER'")
    page.goto(f"{B}/fornecedor/perfil")
    assert page.get_by_label("Município (RJ)", exact=True).input_value() == "Niterói" and page.get_by_label("Bairro", exact=True).input_value() == "Icaraí"
    assert page.locator("img[src^='/api/midia/']").count() == 2 and page.get_by_text("cartao-cnpj.pdf").count() == 1
    ok("cadastro concluído: 2 fotos + documento enviados; bairro da lista de referência reaproveitado (Icaraí, Niterói)")
    page.screenshot(path=f"{S}/cad-02-perfil.png", full_page=True)

    # ── 3) perfil: erro de cidade não apaga as edições ──
    page.fill("#tn", "Ateliê Flor de Lis Festas"); page.get_by_label("Município (RJ)", exact=True).fill("Xyzlândia")
    page.get_by_role("button", name="Salvar perfil").click(); page.wait_for_selector("text=Não encontramos o município")
    assert page.input_value("#tn") == "Ateliê Flor de Lis Festas" and page.get_by_label("Município (RJ)", exact=True).input_value() == "Xyzlândia"
    ok("perfil com erro mantém as edições")
    page.get_by_label("Município (RJ)", exact=True).fill("Chapecó - SC"); page.get_by_role("button", name="Salvar perfil").click()
    page.wait_for_selector("text=apenas no estado do Rio de Janeiro"); ok("município de outro estado é recusado com explicação")
    page.get_by_label("Município (RJ)", exact=True).fill("Petrópolis"); page.get_by_label("Bairro", exact=True).fill("itaipava")
    page.get_by_role("button", name="Salvar perfil").click(); page.wait_for_selector("text=Perfil atualizado")
    assert page.get_by_label("Município (RJ)", exact=True).input_value() == "Petrópolis" and page.get_by_label("Bairro", exact=True).input_value() == "Itaipava"
    ok("qualquer município do RJ e bairro livre (Itaipava, Petrópolis)")
    ctx.close()

    # ── 4) lista do cliente continua sendo a da praça ──
    ctx, page = fresh(); page.goto(f"{B}/fornecedores")
    assert page.locator("#f-loc option", has_text="Itaipava").count() == 0; ok("bairros digitados por fornecedores não poluem o filtro do cliente")
    # ── 5) cadastro de cliente também não perde dados ──
    page.goto(f"{B}/cadastrar"); page.fill("input[name=name]", "Cliente Repetido"); page.fill("input[name=email]", "cliente@planfest.demo"); page.fill("input[name=password]", "outra-senha-123")
    page.locator("input[type=checkbox]").first.check(); page.locator("button[type=submit]").click()
    page.wait_for_selector("[role=alert], .text-pitanga-dark", timeout=10000)
    assert page.input_value("input[name=name]") == "Cliente Repetido"; ok("cadastro de cliente com erro mantém os dados")
    ctx.close()
    print("JS errors:", errors or "nenhum"); br.close()
print("E2E CADASTRO OK")
