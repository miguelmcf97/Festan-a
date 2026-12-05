"""Ajudas comuns dos E2E em Python.

Desde 04/12/2026 a assistente de IA exige conta: os testes que antes conversavam como visitante
usam uma conta nova (e-mail confirmado, saldo cheio), criada direto no banco com a senha das contas demo.
"""
import os, random, subprocess, urllib.parse

B = "http://localhost:3000"
DB = os.environ.get("DATABASE_URL", "postgresql://planfest:planfest@localhost:5432/planfest")
sql = lambda q: subprocess.run(["psql", DB, "-Atc", q], capture_output=True, text=True, check=True).stdout.strip()


def new_account(prefix="cliente", role="CONSUMER", demo=True):
    """Cria uma conta confirmada (senha planfest123) e devolve o e-mail."""
    email = f"{prefix}{random.randint(100000, 999999)}@exemplo.com.br"
    sql(
        "insert into users (id, name, email, password_hash, role, status, lgpd_consent_at, marketing_consent, is_demo, created_at, updated_at, email_verified_at) "
        f"select gen_random_uuid()::text, 'Teste IA', '{email}', password_hash, '{role}', 'ACTIVE', now(), false, {'true' if demo else 'false'}, now(), now(), now() "
        "from users where email = 'cliente@planfest.demo'"
    )
    return email


def login_to(page, email, path="/planejar"):
    """Entra com a conta e segue para `path` (que pode ter ?q=…)."""
    page.goto(f"{B}/entrar?next={urllib.parse.quote(path, safe='')}")
    page.fill("#email", email); page.fill("#password", "planfest123"); page.click("button[type=submit]")
    page.wait_for_load_state("networkidle")


def planejar(q):
    return "/planejar?q=" + urllib.parse.quote(q)
