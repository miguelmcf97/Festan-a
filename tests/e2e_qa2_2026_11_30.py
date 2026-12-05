# E2E das pendências do 2º teste de usabilidade (30/11/2026).
# Requer: servidor em http://localhost:3000 com seed recém-rodado e a IA apontando para o simulador lento:
#   PORT=4012 node tests/mock-anthropic-lento.mjs &
#   AI_PROVIDER=anthropic ANTHROPIC_API_KEY=teste ANTHROPIC_BASE_URL=http://localhost:4012 GEOCODER=off npm start
import os, re, subprocess
from playwright.sync_api import sync_playwright, expect
from e2e_helpers import new_account, login_to

B = "http://localhost:3000"
S = "/home/claude/shots"
DB = os.environ.get("DATABASE_URL", "postgresql://planfest:planfest@localhost:5432/planfest")
MSG = "Aniversário de 6 anos para 80 pessoas em Jacarepaguá, dia 14/03, R$ 8 mil, brinquedos e churrasco"
ok = lambda m: print("✓", m)
sql = lambda q: subprocess.run(["psql", DB, "-Atc", q], capture_output=True, text=True, check=True).stdout.strip()

def login(page, email):
    page.fill("#email", email); page.fill("#password", "planfest123"); page.click("button[type=submit]")

errors = []
with sync_playwright() as p:
    br = p.chromium.launch()
    def fresh():
        ctx = br.new_context(viewport={"width": 1366, "height": 900}); pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e))); return ctx, pg

    # A conta da cliente já gastou todas as mensagens (como a da Marina no teste)
    uid = sql("select id from users where email='cliente@planfest.demo'")
    conv = sql(f"insert into ai_conversations (id, user_id, provider, model, prompt_version) values (gen_random_uuid()::text, '{uid}', 'anthropic', 'x', 'x') returning id").splitlines()[0]
    sql(f"insert into ai_messages (id, conversation_id, role, content) select gen_random_uuid()::text, '{conv}', 'USER', 'msg antiga' from generate_series(1,3)")

    # ── Conta nova (a IA exige conta desde 04/12/2026): contador no envio, indicador de carregamento, plano antes do texto ──
    ctx, page = fresh()
    login_to(page, new_account(), "/planejar")
    expect(page.get_by_text("Você tem 3 de 3 mensagens")).to_be_visible()
    page.fill("#chat-input", MSG); page.keyboard.press("Enter")
    expect(page.get_by_text("Você tem 2 de 3 mensagens")).to_be_visible(timeout=1500)
    ok("contador atualiza no envio (3 → 2 antes da resposta)")
    expect(page.get_by_text("Montando seu planejamento…")).to_be_visible(timeout=2000)
    page.screenshot(path=f"{S}/qa2-01-carregando.png")
    ok("indicador enquanto o plano é montado")
    # o plano chega antes do texto final (o simulador ainda está 'escrevendo')
    expect(page.locator("aside").get_by_text("Churrasqueiros")).to_be_visible(timeout=12000)
    assert page.locator("[role=status]", has_text=re.compile("Escrevendo|Pensando|Montando|Buscando|Lendo")).count() >= 1, "o plano deveria aparecer antes do fim da resposta"
    page.screenshot(path=f"{S}/qa2-02-plano-antes-do-texto.png")
    ok("plano aparece no painel antes do texto final")
    page.wait_for_selector("text=Revise os cards ao lado", timeout=20000)
    reply = page.locator("div.whitespace-pre-line").last.inner_text()
    assert "4.650" not in reply and "Corrijo" not in reply, reply
    ok("valor inventado e 'autocorreção' da IA removidos da resposta")
    # verba: nenhum serviço abaixo do mínimo estimado
    rows = sql("select pi.allocated, pi.est_min from plan_items pi join event_plans ep on ep.id = pi.plan_id order by ep.created_at desc limit 20")
    for r in rows.splitlines():
        a, mn = map(int, r.split("|"))
        assert a == 0 or a >= mn, r
    ok("verba de cada serviço ≥ mínimo estimado (ou 'fora do orçamento')")

    # ── Seleção vira pedido de orçamento (já logado) ──
    page.get_by_role("button", name=re.compile("Solicitar orçamento")).first.click()
    expect(page.get_by_text("1 fornecedor selecionado")).to_be_visible()
    page.get_by_role("button", name="Pedir orçamentos").click()
    expect(page.get_by_role("button", name=re.compile("Enviar 1 solicitação"))).to_be_visible()
    ok("seleção abre o pedido com o fornecedor escolhido")
    page.keyboard.press("Escape")
    # conversa antiga de visitante (antes de 04/12/2026) mantém o saldo de visitante depois do login
    anon = "visitante-antigo-e2e"
    vconv = sql(f"insert into ai_conversations (id, user_id, origin_anon_key, provider, model, prompt_version) values (gen_random_uuid()::text, '{uid}', '{anon}', 'anthropic', 'x', 'x') returning id").splitlines()[0]
    sql(f"insert into ai_messages (id, conversation_id, role, content) values (gen_random_uuid()::text, '{vconv}', 'USER', 'msg de visitante')")
    p2 = br.new_context(viewport={"width": 1366, "height": 900}).new_page()
    login_to(p2, "cliente@planfest.demo", f"/planejar?c={vconv}")
    expect(p2.get_by_text("Você tem 2 de 3 mensagens")).to_be_visible()
    ok("conversa antiga de visitante mantém o saldo de visitante (conta já sem mensagens)")
    p2.goto(B); expect(p2.get_by_text("Suas mensagens com a assistente acabaram")).to_be_visible()
    ok("na home, vale o saldo da conta (esgotado)")
    ctx.close()

    # ── Admin: mensagem em /seja-fornecedor, métrica de visitantes, botão Verificar ──
    ctx, page = fresh(); page.goto(f"{B}/entrar"); login(page, "admin@planfest.demo"); page.wait_for_url(f"{B}/admin")
    expect(page.get_by_text(re.compile(r"de visitantes \(iniciadas sem login\)"))).to_be_visible(); ok("métrica separa visitantes de clientes cadastrados")
    page.goto(f"{B}/seja-fornecedor"); expect(page.get_by_text("Você está conectado como administrador")).to_be_visible()
    assert page.get_by_text("conta de cliente").count() == 0; ok("/seja-fornecedor com admin mostra a mensagem certa")
    page.goto(f"{B}/admin/fornecedores?aba=verificar")
    btn = page.get_by_role("button", name=re.compile("^Verificar")).first
    expect(btn).to_be_disabled(); page.locator("input[name=conferido]").first.check(); expect(btn).to_be_enabled()
    ok("'Verificar' só fica ativo depois de marcar a conferência")
    ctx.close()

    # ── Fornecedor: sem WhatsApp, pagamento visível, bairro com erro de digitação ──
    ctx, page = fresh(); page.goto(f"{B}/entrar"); login(page, "fornecedor@planfest.demo"); page.wait_for_url(f"{B}/fornecedor")
    page.goto(f"{B}/fornecedor/perfil")
    assert page.get_by_label("WhatsApp").count() == 0; ok("perfil sem campo de WhatsApp")
    page.get_by_label("Município (RJ)", exact=True).fill("Rio de Janeiro"); page.get_by_label("Bairro", exact=True).fill("barra da tijuka")
    page.get_by_role("button", name="Salvar perfil").click(); page.wait_for_selector("text=Bairro registrado como “Barra da Tijuca”")
    assert page.get_by_label("Bairro", exact=True).input_value() == "Barra da Tijuca"; ok("bairro com erro de digitação vira o bairro do catálogo ('barra da tijuka' → Barra da Tijuca)")
    qid = sql("select q.id from quote_requests q join providers p on p.id=q.provider_id join users u on u.id=p.owner_id where u.email='fornecedor@planfest.demo' and q.status='NEW' limit 1")
    page.goto(f"{B}/fornecedor/oportunidades/{qid}"); expect(page.get_by_text("Como funciona o pagamento")).to_be_visible()
    ok("orientação de pagamento também para o fornecedor, já no pedido novo")
    ctx.close()
    ctx, page = fresh(); page.goto(f"{B}/seja-fornecedor")
    assert page.get_by_label("WhatsApp").count() == 0; ok("cadastro sem campo de WhatsApp")
    ctx.close()

    print("JS errors:", errors or "nenhum"); br.close()
print("E2E QA2 OK")
