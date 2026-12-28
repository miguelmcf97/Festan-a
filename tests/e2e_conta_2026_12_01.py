# E2E (01/12/2026): confirmação de e-mail por código, recuperação de senha, Minha conta (LGPD),
# reativação de administrador suspenso, termos/política e proteção do banco.
# Requer: servidor em http://localhost:3000 com seed recém-rodado, APP_ENV=staging, GEOCODER=off,
# MAIL_OUTBOX_DIR=/tmp/planfest-outbox e APP_URL=http://localhost:3000.
import glob, json, os, random, re, subprocess, time
from playwright.sync_api import sync_playwright, expect

B = "http://localhost:3000"
OUT = os.environ.get("MAIL_OUTBOX_DIR", "/tmp/planfest-outbox")
DB = os.environ.get("DATABASE_URL", "postgresql://planfest:planfest@localhost:5432/planfest")
sql = lambda q: subprocess.run(["psql", DB, "-Atc", q], capture_output=True, text=True, check=True).stdout.strip()
ok = lambda m: print("✓", m)
errors = []
R = random.randint(10000, 99999)

def mails(to):
    out = []
    for f in sorted(glob.glob(f"{OUT}/*.json")):
        m = json.load(open(f))
        if m["to"] == to: out.append(m)
    return out

def wait_mail(to, n=1, timeout=10):
    t0 = time.time()
    while time.time() - t0 < timeout:
        ms = mails(to)
        if len(ms) >= n: return ms[-1]
        time.sleep(0.25)
    raise AssertionError(f"e-mail para {to} não chegou")

code_of = lambda m: re.search(r"\b(\d{6})\b", m["text"]).group(1)

def signup(page, name, email, pw="Senha-forte-2026"):
    page.goto(f"{B}/cadastrar")
    page.fill("input[name=name]", name); page.fill("input[name=email]", email); page.fill("input[name=password]", pw)
    page.locator("input[name=consent]").check(); page.locator("button[type=submit]").click()

def login(page, email, pw):
    page.goto(f"{B}/entrar"); page.fill("#email", email); page.fill("#password", pw); page.click("button[type=submit]")
    page.wait_for_load_state("networkidle")

with sync_playwright() as p:
    br = p.chromium.launch()
    def fresh():
        ctx = br.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True); pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e))); return ctx, pg

    # ── 1) cadastro → código por e-mail → painel ──
    ana = f"ana{R}@exemplo.com.br"
    ctx, page = fresh(); signup(page, "Ana Teste", ana)
    page.wait_for_url(re.compile(r"/confirmar-email\?next=%2Fpainel"))
    m = wait_mail(ana); code = code_of(m)
    assert code in m["subject"] and "Confirme" in m["html"]
    expect(page.get_by_text(f"Enviamos um código de 6 números para {ana}")).to_be_visible()
    expect(page.get_by_text("Confirme seu e-mail para usar sua conta.")).to_be_visible()
    ok("cadastro envia o código de 6 números e abre a tela de confirmação")
    page.goto(f"{B}/painel"); page.wait_for_url(re.compile(r"/confirmar-email")); ok("área privada bloqueada até confirmar o e-mail")
    wrong = "000000" if code != "000000" else "111111"
    page.fill("#code", wrong); page.get_by_role("button", name="Confirmar e-mail").click()
    expect(page.get_by_text("Código incorreto. Você ainda tem 4 tentativas.")).to_be_visible(); ok("código errado: avisa as tentativas restantes")
    page.get_by_role("button", name="Enviar novo código").click()
    expect(page.get_by_text(re.compile(r"Aguarde \d+ segundos"))).to_be_visible(); ok("reenvio limitado a 1 por minuto")
    page.fill("#code", code); page.get_by_role("button", name="Confirmar e-mail").click()
    page.wait_for_url(f"{B}/painel"); expect(page.get_by_text("Confirme seu e-mail para usar sua conta.")).to_have_count(0)
    assert sql(f"select email_verified_at is not null from users where email='{ana}'") == "t"
    ok("código certo confirma o e-mail e libera o painel")

    # ── 2) e-mail digitado errado: corrige e recebe o código no endereço certo ──
    typo, right = f"bruno{R}@exmplo.com", f"bruno{R}@exemplo.com.br"
    c2, p2 = fresh(); signup(p2, "Bruno Teste", typo); p2.wait_for_url(re.compile(r"/confirmar-email"))
    p2.get_by_role("button", name="Digitei o e-mail errado").click()
    p2.fill("#fix-email", right); p2.get_by_role("button", name="Corrigir e enviar código").click()
    expect(p2.get_by_text(f"E-mail corrigido. Enviamos o código para {right}.")).to_be_visible()
    p2.fill("#code", code_of(wait_mail(right))); p2.get_by_role("button", name="Confirmar e-mail").click(); p2.wait_for_url(f"{B}/painel")
    assert sql(f"select count(*) from users where email='{typo}'") == "0"
    ok("e-mail corrigido antes de confirmar; código chega no endereço certo"); c2.close()

    # ── 3) esqueci minha senha ──
    other_ctx, other = fresh(); login(other, ana, "Senha-forte-2026"); other.goto(f"{B}/painel"); assert other.url.endswith("/painel")
    c3, p3 = fresh(); p3.goto(f"{B}/entrar"); p3.get_by_role("link", name="Esqueci minha senha").click(); p3.wait_for_url(f"{B}/esqueci-senha")
    generic = "Se houver uma conta com esse e-mail, enviamos um link"
    p3.fill("#email", f"ninguem{R}@exemplo.com.br"); p3.get_by_role("button", name="Enviar link").click()
    expect(p3.get_by_text(re.compile(generic))).to_be_visible()
    before = len(mails(ana))
    p3.fill("#email", ana); p3.get_by_role("button", name="Enviar link").click(); expect(p3.get_by_text(re.compile(generic))).to_be_visible()
    m = wait_mail(ana, before + 1); link = re.search(r"https?://\S+/redefinir-senha\?token=[\w-]+", m["text"]).group(0)
    assert not mails(f"ninguem{R}@exemplo.com.br"); ok("mesma resposta para e-mail com e sem conta; link enviado só para quem tem conta")
    p3.goto(link); p3.fill("#password", "Nova-senha-2026"); p3.fill("#confirm", "Outra-coisa-2026"); p3.get_by_role("button", name="Salvar nova senha").click()
    expect(p3.get_by_text("As duas senhas não são iguais.")).to_be_visible()
    p3.fill("#confirm", "Nova-senha-2026"); p3.get_by_role("button", name="Salvar nova senha").click()
    p3.wait_for_url(re.compile(r"/entrar\?ok=")); expect(p3.get_by_text("Senha alterada. Entre com a nova senha.")).to_be_visible()
    assert "alterada" in wait_mail(ana, before + 2)["subject"]; ok("senha redefinida pelo link e aviso de senha alterada enviado")
    other.goto(f"{B}/painel"); other.wait_for_url(re.compile(r"/entrar")); ok("sessões abertas encerradas após a redefinição")
    p3.goto(link); expect(p3.get_by_text("Este link venceu ou já foi usado.")).to_be_visible(); ok("link de redefinição é de uso único")
    login(p3, ana, "Senha-forte-2026"); expect(p3.get_by_text("E-mail ou senha incorretos.")).to_be_visible()
    login(p3, ana, "Nova-senha-2026"); p3.wait_for_url(f"{B}/painel"); ok("senha antiga recusada, nova aceita")
    c3.close(); other_ctx.close(); ctx.close()

    # ── 4) login de conta antiga sem e-mail confirmado ──
    sql("update users set email_verified_at = null where email = 'cliente2@planfest.demo'")
    c4, p4 = fresh(); login(p4, "cliente2@planfest.demo", "planfest123"); p4.wait_for_url(re.compile(r"/confirmar-email"))
    p4.fill("#code", code_of(wait_mail("cliente2@planfest.demo"))); p4.get_by_role("button", name="Confirmar e-mail").click(); p4.wait_for_url(f"{B}/painel")
    ok("conta sem e-mail confirmado recebe o código no login"); c4.close()

    # ── 5) Minha conta: correção, consentimento, senha, exportação e exclusão ──
    c5, p5 = fresh(); login(p5, ana, "Nova-senha-2026"); p5.goto(f"{B}/conta")
    p5.fill("#name", "Ana Corrigida"); p5.locator("input[name=marketing]").check(); p5.get_by_role("button", name="Salvar dados").click()
    expect(p5.get_by_text("Dados salvos.")).to_be_visible()
    assert sql(f"select name || '|' || marketing_consent from users where email='{ana}'") == "Ana Corrigida|true"; ok("nome corrigido e consentimento de novidades registrado")
    p5.fill("#current", "errada-123"); p5.fill("#password", "Mais-nova-2026"); p5.get_by_role("button", name="Trocar senha").click()
    expect(p5.get_by_text("A senha atual está incorreta.")).to_be_visible(); ok("troca de senha exige a senha atual")
    with p5.expect_download() as dl:
        p5.get_by_role("link", name="Baixar meus dados").click()
    data = json.load(open(dl.value.path()))
    assert data["conta"]["email"] == ana and "passwordHash" not in data["conta"] and "registros_de_acesso" in data
    assert not any("password" in k.lower() for k in data["conta"].keys()); ok("exportação em JSON com a conta, sem hash de senha")
    p5.fill("#del-password", "Nova-senha-2026"); p5.fill("#del-confirm", "apagar"); p5.get_by_role("button", name="Excluir minha conta").click()
    expect(p5.get_by_text("Digite EXCLUIR para confirmar.")).to_be_visible()
    p5.fill("#del-confirm", "EXCLUIR"); p5.get_by_role("button", name="Excluir minha conta").click()
    p5.wait_for_url(re.compile(r"/\?ok=")); expect(p5.get_by_text("Sua conta foi excluída.")).to_be_visible()
    row = sql(f"select status || '|' || name || '|' || (phone is null) from users where email like 'excluido+%' order by updated_at desc limit 1")
    assert row == "ANONYMIZED|Conta excluída|true", row
    assert sql(f"select count(*) from users where email='{ana}'") == "0"
    login(p5, ana, "Nova-senha-2026"); expect(p5.get_by_text("E-mail ou senha incorretos.")).to_be_visible()
    ok("exclusão anonimiza a conta e impede novo login"); c5.close()

    # ── 6) exclusão bloqueada com reserva em andamento ──
    c6, p6 = fresh(); login(p6, "cliente@planfest.demo", "planfest123")
    active = sql("select count(*) from bookings b join users u on u.id=b.consumer_id join events e on e.id=b.event_id where u.email='cliente@planfest.demo' and b.status in ('PENDING_CONFIRMATION','CONFIRMED') and (e.date is null or e.date >= current_date)")
    if active != "0":
        p6.goto(f"{B}/conta"); p6.fill("#del-password", "planfest123"); p6.fill("#del-confirm", "EXCLUIR"); p6.get_by_role("button", name="Excluir minha conta").click()
        expect(p6.get_by_text(re.compile(r"Cancele ou conclua antes de excluir a conta"))).to_be_visible(); ok(f"exclusão bloqueada: {active} reserva(s)/contratação(ões) em andamento")
    c6.close()

    # ── 7) administrador suspenso pode ser reativado ──
    miguel = f"miguel{R}@exemplo.com.br"
    sql(f"insert into users (id, name, email, password_hash, role, status, lgpd_consent_at, email_verified_at) values ('adm-{R}', 'Miguel Admin', '{miguel}', 'x', 'ADMIN', 'SUSPENDED', now(), now())")
    c7, p7 = fresh(); login(p7, "admin@planfest.demo", "planfest123"); p7.goto(f"{B}/admin/usuarios?q={miguel}")
    row = p7.locator("tr", has_text=miguel); expect(row.get_by_text("Suspenso")).to_be_visible()
    row.get_by_role("button", name="Reativar").click(); p7.wait_for_load_state("networkidle")
    assert sql(f"select status from users where email='{miguel}'") == "ACTIVE"; ok("administrador suspenso reativado pela tela de Usuários")
    p7.goto(f"{B}/admin/usuarios?q=admin@planfest.demo"); me_row = p7.locator("tr", has_text="admin@planfest.demo")
    expect(me_row.get_by_role("button", name="Suspender")).to_have_count(0); ok("a própria conta continua sem botão de suspender")

    # ── 8) Lançamento, termos e política ──
    p7.goto(f"{B}/admin/lancamento")
    for txt in ["Envio de e-mails", "Banco de produção protegido", "Identificação do controlador", "Revisão por advogado"]:
        expect(p7.get_by_text(re.compile(txt)).first).to_be_visible()
    expect(p7.get_by_text("Recuperação de senha e confirmação de e-mail")).to_have_count(0); ok("lista de lançamento com e-mail, banco e LGPD")
    c7.close()
    c8, p8 = fresh(); p8.goto(f"{B}/privacidade")
    for txt in ["Quem trata seus dados", "Transferência internacional", "Por quanto tempo guardamos", "Seus direitos e como exercê-los", "pf_session"]:
        expect(p8.get_by_text(txt).first).to_be_visible()
    expect(p8.locator("mark", has_text="[a definir]").first).to_be_visible()
    p8.goto(f"{B}/termos"); expect(p8.get_by_text("É preciso ter 18 anos ou mais e plena capacidade civil.")).to_be_visible()
    p8.goto(f"{B}/cadastrar"); expect(p8.get_by_text("Tenho 18 anos ou mais")).to_be_visible(); ok("termos, política e aceite atualizados")
    c8.close()

    # ── 9) cadastro de fornecedor também pede o código antes do painel ──
    def cnpj():
        n = [random.randint(0, 9) for _ in range(8)] + [0, 0, 0, 1]
        for w in ([5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]):
            r = sum(a * b for a, b in zip(n, w)) % 11
            n.append(0 if r < 2 else 11 - r)
        return "".join(map(str, n))
    forn = f"forn{R}@exemplo.com.br"
    c9, p9 = fresh(); p9.goto(f"{B}/seja-fornecedor")
    p9.fill("#rn", "Fornecedora Teste"); p9.fill("#em", forn); p9.fill("#pw", "senha-forte-123"); p9.fill("#ph", "(21) 98888-7777")
    p9.fill("#tn", f"Doces da Ana {R}"); p9.fill("#dc", cnpj())
    p9.fill("#ds", "Doces finos e bolos decorados para festas infantis, casamentos e aniversários no Rio.")
    p9.check("input[name=categoryId] >> nth=0")
    p9.fill("#cep", "24220-031"); p9.fill("#addr", "Rua Gavião Peixoto"); p9.fill("#addrn", "10")
    p9.get_by_role("button", name=re.compile(r"Região Metropolitana do Rio")).click()
    p9.get_by_label("Município (RJ)", exact=True).fill("Niterói"); p9.get_by_label("Bairro", exact=True).fill("Icaraí")
    p9.check("input[name=consent]"); p9.get_by_role("button", name="Enviar cadastro para análise").click()
    p9.wait_for_url(re.compile(r"/confirmar-email\?next=(%2F|/)fornecedor"), timeout=20000)
    p9.fill("#code", code_of(wait_mail(forn))); p9.get_by_role("button", name="Confirmar e-mail").click(); p9.wait_for_url(f"{B}/fornecedor")
    ok("cadastro de fornecedor: código por e-mail e depois o painel"); c9.close()
    br.close()

assert not errors, errors
print("\nTodos os cenários de conta, e-mail e LGPD passaram.")
