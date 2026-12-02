# Testes de segurança (caixa-preta + cinza) contra o site rodando localmente em modo produção.
# Requer: servidor em http://localhost:3000 (npm run build && npm start) com seed recém-rodado.
# Cada teste imprime ✓ (protegido) ou ✗ VULNERÁVEL; o script termina com código 1 se houver falha.
import re, struct, sys, zlib, subprocess, os
from playwright.sync_api import sync_playwright

B = "http://localhost:3000"
DB = os.environ.get("DATABASE_URL", "postgresql://planfest:planfest@localhost:5432/planfest")
sql = lambda q: subprocess.run(["psql", DB, "-Atc", q], capture_output=True, text=True, check=True).stdout.strip()
results = []
def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("✓ " if cond else "✗ VULNERÁVEL: ") + name + (f" — {detail}" if detail and not cond else ""))

def png():
    raw = b"".join(b"\x00" + b"\xff\x00\x00" * 4 for _ in range(4))
    c = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return b"\x89PNG\r\n\x1a\n" + c(b"IHDR", struct.pack(">IIBBBBB", 4, 4, 8, 2, 0, 0, 0)) + c(b"IDAT", zlib.compress(raw)) + c(b"IEND", b"")

with sync_playwright() as p:
    br = p.chromium.launch()

    def session(email=None, headers=None):
        ctx = br.new_context(extra_http_headers=headers or {})
        page = ctx.new_page()
        if email:
            page.goto(f"{B}/entrar"); page.fill("#email", email); page.fill("#password", "planfest123"); page.click("button[type=submit]")
            page.wait_for_load_state("networkidle")
        return ctx, page

    anon_ctx, anon = session()
    req = anon_ctx.request

    # 1. Cabeçalhos de segurança e cookies
    r = req.get(B + "/")
    h = r.headers
    for k in ["content-security-policy", "x-frame-options", "x-content-type-options", "strict-transport-security", "referrer-policy"]:
        check(f"cabeçalho {k}", k in h)
    check("sem X-Powered-By", "x-powered-by" not in h)
    c_ctx, c_page = session("cliente@planfest.demo")
    ck = {c["name"]: c for c in c_ctx.cookies()}
    s = ck.get("pf_session", {})
    check("cookie de sessão HttpOnly", s.get("httpOnly"))
    check("cookie de sessão SameSite=Lax", s.get("sameSite") == "Lax")
    check("cookie de sessão Secure", s.get("secure"))

    # 2. Rotas privadas sem login
    for path in ["/painel", "/fornecedor", "/admin", "/admin/usuarios", "/notificacoes"]:
        r = req.get(B + path, max_redirects=0)
        check(f"{path} sem login redireciona para /entrar", r.status in (302, 303, 307, 308) and "/entrar" in r.headers.get("location", ""))
    r = req.post(B + "/api/fornecedor/midia", multipart={"kind": "PHOTO", "file": {"name": "a.png", "mimeType": "image/png", "buffer": png()}})
    check("upload sem login recusado (401)", r.status == 401, str(r.status))

    # 3. Papel errado e acesso a registros de outros (IDOR)
    q_cliente = sql("select q.id from quote_requests q join users u on u.id=q.consumer_id where u.email='cliente@planfest.demo' limit 1")
    q_outro_forn = sql("select q.id from quote_requests q join providers p on p.id=q.provider_id join users u on u.id=p.owner_id where u.email<>'fornecedor@planfest.demo' limit 1")
    c2_ctx, c2 = session("cliente2@planfest.demo")
    r = c2_ctx.request.get(f"{B}/painel/solicitacoes/{q_cliente}")
    check("cliente não vê solicitação de outro cliente", r.status == 404, str(r.status))
    r = c2_ctx.request.get(f"{B}/admin", max_redirects=0)
    check("cliente não entra no /admin", r.status in (302, 303, 307) and "/admin" not in r.headers.get("location", ""), r.headers.get("location", ""))
    f_ctx, f = session("fornecedor@planfest.demo")
    r = f_ctx.request.get(f"{B}/fornecedor/oportunidades/{q_outro_forn}")
    check("fornecedor não vê oportunidade de outro fornecedor", r.status == 404, str(r.status))
    r = f_ctx.request.get(f"{B}/admin/usuarios", max_redirects=0)
    check("fornecedor não entra no /admin/usuarios", r.status != 200, str(r.status))

    # 4. Uploads maliciosos (logado como fornecedor)
    fr = f_ctx.request
    html = b"<html><script>alert(document.cookie)</script></html>"
    r = fr.post(B + "/api/fornecedor/midia", multipart={"kind": "PHOTO", "file": {"name": "foto.jpg", "mimeType": "image/jpeg", "buffer": html}})
    check("HTML disfarçado de JPG recusado", r.status == 415, str(r.status))
    svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    r = fr.post(B + "/api/fornecedor/midia", multipart={"kind": "PHOTO", "file": {"name": "x.svg", "mimeType": "image/svg+xml", "buffer": svg}})
    check("SVG com script recusado", r.status == 415, str(r.status))
    r = fr.post(B + "/api/fornecedor/midia", multipart={"kind": "DOCUMENT", "file": {"name": "big.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-" + b"0" * 6_000_000}})
    check("arquivo acima do limite recusado (413)", r.status == 413, str(r.status))
    r = c2_ctx.request.post(B + "/api/fornecedor/midia", multipart={"kind": "PHOTO", "file": {"name": "a.png", "mimeType": "image/png", "buffer": png()}})
    check("cliente não envia arquivo de fornecedor", r.status == 401, str(r.status))
    r = fr.post(B + "/api/fornecedor/midia", multipart={"kind": "DOCUMENT", "file": {"name": "doc.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1.4\n%%EOF\n" + b" " * 20}})
    doc_id = r.json().get("id") if r.ok else None
    check("documento válido aceito", bool(doc_id), str(r.status))
    if doc_id:
        check("documento invisível para visitante", req.get(f"{B}/api/midia/{doc_id}").status == 404)
        check("documento invisível para outro cliente", c2_ctx.request.get(f"{B}/api/midia/{doc_id}").status == 404)
        r = fr.get(f"{B}/api/midia/{doc_id}")
        check("documento servido sem cache compartilhado", "no-store" in r.headers.get("cache-control", ""), r.headers.get("cache-control", ""))
        r = fr.get(f"{B}/api/midia/{doc_id}")
        check("documento com nosniff", r.headers.get("x-content-type-options") == "nosniff")

    # 5. XSS armazenado: descrição do fornecedor com HTML
    payload = '<img src=x onerror="window.__xss=1">'
    sql(f"update providers set short_pitch = '{payload}' where slug = 'casa-ventania-eventos'")
    page = anon
    page.goto(f"{B}/fornecedores/casa-ventania-eventos")
    check("XSS armazenado não executa (texto escapado)", page.evaluate("window.__xss") is None and page.locator("img[src=x]").count() == 0)
    sql("update providers set short_pitch = 'Casa de festas' where slug = 'casa-ventania-eventos'")

    # 6. Injeção de SQL na busca do admin
    a_ctx, a = session("admin@planfest.demo")
    r = a_ctx.request.get(f"{B}/admin/usuarios?q=%27%20OR%201%3D1%20--")
    check("busca do admin resiste a injeção de SQL", r.status == 200 and "Nenhum usuário com esses filtros" in r.text(), str(r.status))
    r = req.get(f"{B}/fornecedores?q=%27%3B%20DROP%20TABLE%20users%3B%20--")
    check("busca pública resiste a injeção de SQL", r.status == 200 and sql("select count(*) from users") != "0")

    # 7. Redirecionamento aberto no login
    for evil in ["//evil.example", "/\\evil.example", "/\t/evil.example", "https://evil.example"]:
        ctx, pg = session()
        pg.goto(f"{B}/entrar?next={evil}"); pg.fill("#email", "cliente@planfest.demo"); pg.fill("#password", "planfest123"); pg.click("button[type=submit]")
        pg.wait_for_load_state("networkidle")
        check(f"login não redireciona para fora ({evil!r})", pg.url.startswith(B), pg.url)
        ctx.close()

    # 8. Força bruta no login e falsificação de IP (X-Forwarded-For)
    # cada tentativa finge vir de um IP diferente; o limite por conta precisa segurar mesmo assim
    blocked = False
    for i in range(20):
        c, pg2 = session(headers={"x-forwarded-for": f"203.0.113.{i}"})
        pg2.goto(f"{B}/entrar"); pg2.fill("#email", "admin@planfest.demo"); pg2.fill("#password", f"errada-{i}"); pg2.click("button[type=submit]")
        pg2.wait_for_selector("[role=alert], .text-pitanga-dark", timeout=10000)
        if pg2.get_by_text("Muitas tentativas").count():
            blocked = True
        c.close()
        if blocked:
            break
    check("força bruta bloqueada mesmo trocando o X-Forwarded-For", blocked)

    # 9. Credenciais de demonstração expostas
    anon.goto(f"{B}/entrar")
    check("tela de login não mostra senhas de demonstração", anon.get_by_text("planfest123").count() == 0)

    # 10. Dados pessoais: CPF/CNPJ nunca públicos
    doc = sql("select document from providers where slug='casa-ventania-eventos'")
    page.goto(f"{B}/fornecedores/casa-ventania-eventos")
    check("CPF/CNPJ não aparece na página pública", doc not in page.content() and doc not in re.sub(r"\D", "", page.inner_text("main")))
    r = req.get(f"{B}/api/locais?cidade=rio")
    check("/api/locais só devolve municípios", set(r.json().keys()) == {"cidades"})

    # 11. Rotas internas
    check("/api/cron/lembretes sem segredo responde 404", req.get(f"{B}/api/cron/lembretes").status == 404)
    r = req.get(f"{B}/api/health")
    check("/api/health não expõe região/infra", "region" not in r.text(), r.text()[:120])

    # 12. Conta, e-mail e LGPD (01/12/2026)
    check("/api/conta/exportar sem login responde 401", req.get(f"{B}/api/conta/exportar").status == 401)
    r = req.get(f"{B}/conta", max_redirects=0)
    check("/conta sem login redireciona para /entrar", r.status in (303, 307, 308) and "/entrar" in (r.headers.get("location") or ""), str(r.status))
    r = req.get(f"{B}/redefinir-senha?token=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")
    check("token de redefinição inventado é recusado", "venceu ou já foi usado" in r.text())
    check("página de redefinição não envia Referer", 'name="referrer" content="no-referrer"' in r.text())
    r = req.get(f"{B}/confirmar-email", max_redirects=0)
    check("/confirmar-email sem login redireciona para /entrar", r.status in (303, 307, 308) and "/entrar" in (r.headers.get("location") or ""), str(r.status))

    br.close()

bad = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(bad)}/{len(results)} verificações ok")
if bad:
    print("Falhas:", *bad, sep="\n - ")
    sys.exit(1)
