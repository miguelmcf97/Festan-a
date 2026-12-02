# Arquitetura técnica

> Última revisão: 24/11/2026

## 1. Decisões e justificativas

| Decisão | Escolha | Por quê | Alternativas descartadas |
|---|---|---|---|
| Framework | **Next.js 16 (App Router) + React 19 + TypeScript** | SSR para SEO local; front e back no mesmo serviço (1 container na VPS); Server Actions com checagem de origem | Vite/React do Lovable + API separada (2 serviços, SEO fraco) |
| Banco | **PostgreSQL 16** | Relacional, transações para o fluxo comercial, JSONB para preferências; PostGIS disponível para o futuro | — |
| ORM / migrações | **Drizzle ORM + drizzle-kit** | TypeScript puro, sem binários nativos (Prisma precisa baixar engines — bloqueado no ambiente de build e mais peso na imagem); SQL de migração legível em `drizzle/` | Prisma |
| Estilo | **Tailwind CSS 4** + componentes próprios (`src/components/ui.tsx`) | Leve, sem dependência de biblioteca de componentes | shadcn/ui (possível no futuro) |
| Fontes | Bricolage Grotesque + Figtree via `@fontsource` (self-hosted) | Sem chamada a terceiros (CSP e LGPD) | Google Fonts em runtime |
| IA | **Claude (Anthropic API)** via interface `PlannerEngine`; padrão `claude-haiku-5-5` desde 24/11/2026 (mais rápido e ~20× mais barato; `AI_MODEL` troca) | Tool use nativo; troca de modelo/fornecedor sem tocar regra de negócio | Acoplar regra ao SDK |
| Autenticação | Própria: bcrypt (custo 12) + sessão em banco (token aleatório, só o SHA-256 é salvo) + cookie httpOnly/SameSite=Lax/Secure | Controle total, sem serviço externo, revogação imediata | Auth.js (pode ser adotado para login Google na Fase 2) |
| Deploy | Docker (Next standalone) + Nginx no host + certbot | Barato, previsível, portável | PaaS |

## 2. Estrutura de pastas

```
src/
  app/                 rotas (páginas, server actions, API)
    planejar/          chat com IA (cliente) + ações de solicitação
    fornecedores/      catálogo e perfil público
    painel/            área do cliente
    fornecedor/        área do fornecedor
    admin/             administração
    api/ai/chat        endpoint do chat (rate limited)
    api/health         healthcheck
  components/          UI reutilizável
  lib/                 funções puras (formatação, geo, CPF/CNPJ, máquina de estados)
  server/
    db/schema.ts       modelo de dados (fonte da verdade)
    auth.ts            sessões, papéis, auditoria
    ai/                motor de IA: prompts, ferramentas, engines, extração, orquestrador
    services/          regras de negócio (busca, planejamento, solicitações/propostas/contratações)
    security/          rate limiting
  proxy.ts             redireciona áreas privadas sem sessão (Next 16 "proxy", ex-middleware)
drizzle/               migrações SQL
scripts/               seed demo, modelo financeiro, backup, deploy
deploy/nginx/          configuração do proxy reverso
docs/                  documentação de produto, negócio e técnica
tests/                 unitários (vitest) e E2E (Playwright)
```

## 3. Módulos (mapeamento do briefing)

| # | Módulo | Onde |
|---|---|---|
| 1–2 | Autenticação e usuários | `server/auth.ts`, `app/auth-actions.ts`, `app/entrar`, `app/cadastrar` |
| 3 | Prestadores | `app/seja-fornecedor`, `app/fornecedor`, `server/services/providers.ts` |
| 4–5 | Categorias e serviços | tabelas `categories` (árvore, editável no admin) e `services` |
| 6 | Busca e geolocalização | `server/services/search.ts` (Haversine + raio + áreas atendidas + agenda + capacidade) |
| 7 | Planejamento de eventos | `server/services/planning.ts` (pacotes por tipo, estimativas, alocação, versões) |
| 8–9 | IA e recomendações | `server/ai/*` |
| 10–12 | Solicitações, propostas, contratações | `server/services/quotes.ts` + `lib/quote-rules.ts` (máquina de estados) |
| 13 | Avaliações | `reviews` (1 por contratação concluída, moderação) |
| 14 | Notificações | tabela `notifications` (no app); e-mail/WhatsApp na Fase 2 via fila |
| 15 | Administração | `app/admin/*` |
| 16–17 | Monetização e pagamentos futuros | `platform_settings` (parâmetros) e `transactions` (reservada; o MVP não grava) |

## 4. Modelo de dados (resumo)

```
users ─┬─< sessions
       ├─< providers ─┬─< provider_categories >─ categories (árvore parent_id)
       │              ├─< provider_service_areas >─ locations
       │              ├─< services, portfolio_items, availability
       │              └─< reviews
       ├─< events ─┬─< event_plans ─< plan_items >─ categories
       │           ├─< ai_conversations ─< ai_messages
       │           └─< quote_requests ─┬─< quote_messages
       │                               └─< proposals ─── bookings ─┬── reviews
       │                                                           └─< transactions (futuro)
       ├─< notifications, complaints, audit_logs
platform_settings (chave/valor JSON)
```

Regras de integridade relevantes: `quote_requests (event_id, provider_id, category_id)` único; `bookings.proposal_id` único; `reviews.booking_id` único; `availability (provider_id, date)` único; dinheiro sempre em centavos (`integer`).

## 5. Arquitetura da IA

```
Navegador ──POST /api/ai/chat──► rate limit (usuário/visitante + IP)
                                   │
                                   ▼
                          agent.chat()  ── carrega conversa (dono verificado)
                                   │      monta system prompt versionado com:
                                   │      catálogo de categorias + estado do evento (JSON) + plano atual
                                   ▼
                    PlannerEngine (getEngine)
          ┌────────────────────────┴───────────────────────┐
   AnthropicEngine (Claude, tool use,               RulesEngine (modo demonstração:
   até 6 rodadas, cache do system prompt)           extração por regras, mesmas ferramentas)
          └────────────────────────┬───────────────────────┘
                                   ▼
          Ferramentas (tools.ts) — ÚNICA ponte com os dados:
            atualizar_evento      → grava no evento; resolve bairro → locations
            montar_planejamento   → planning.computePlan (números calculados no servidor) → event_plans
            buscar_fornecedores   → search.searchProviders (somente APPROVED, filtros reais)
            verificar_disponibilidade → availability
                                   ▼
          Persistência: ai_messages (USER/ASSISTANT/TOOL + payload), tokens e custo em ai_conversations
          Resposta: texto + UiPayload { plano, recomendações (cards) } + estado do evento
```

Controles: histórico limitado a 12 mensagens (o estado vai estruturado), `max_tokens` 900, validação zod de todas as entradas de ferramenta, categorias desconhecidas ignoradas e reportadas, erro do provedor → mensagem amigável sem perder o plano. Versão do prompt em `PROMPT_VERSION` (atual: `planner-v1.1.0`); nova versão = novo identificador (não editar o histórico).

**Prompt v1.2 (24/11/2026).** Modelo padrão Haiku 5.5; o prompt recebe o idioma da resposta e quantas mensagens a pessoa ainda tem (limite de 3 por cliente, em `src/server/services/ai-usage.ts`, conferido na rota antes de chamar o modelo). Com poucas mensagens, a IA monta o plano já na primeira resposta assumindo valores razoáveis e, na última, não faz perguntas. O progresso transmitido agora vai como código (`reading`, `tool:<nome>`, `writing`) e a tela traduz.

**Idiomas (pt/en).** Cookie `pf_lang` (padrão português), seletor no canto superior direito (`src/components/lang-switch.tsx`, funciona sem JavaScript). Servidor: `getT()` em `src/server/i18n.ts`; cliente: `useLang()` em `src/components/i18n-client.tsx`; textos como `t("pt", "en")` no próprio componente. Nomes de categorias e rótulos de status têm tradução em `src/lib/i18n.ts` e `src/lib/format.ts`; mensagens de retorno das ações são gravadas em português e traduzidas na tela por `src/lib/messages-en.ts`. Textos do plano (resumo, alertas, dicas) e motivos da busca são gerados no idioma do pedido. Não são traduzidos: o que as pessoas escrevem, nomes de bairros e o corpo dos avisos já gravados (o título é traduzido pelo tipo). Dinheiro continua em reais. O modo demonstração (regras, sem LLM) responde só em português.

**Desempenho (prompt v1.1, 23/11/2026).** Medido no site de teste (Netlify em Ohio + Neon em outra região), primeira mensagem do exemplo do briefing: **25,2 s → 13,9 s** no total, com o primeiro sinal de progresso em ~3 s.

| O que mudou | Efeito |
|---|---|
| `montar_planejamento` aceita `evento` e já busca fornecedores das essenciais (em paralelo) | 2 rodadas do modelo em vez de 4+ |
| Ferramentas da mesma rodada em paralelo (atualizações do evento primeiro) | menos espera em buscas múltiplas |
| Cache de prompt só na parte fixa (instruções + catálogo); estado do evento em bloco separado | o cache passa a ser aproveitado entre mensagens |
| Respostas ≤ 90 palavras, `max_tokens` 900 | menos tokens de saída (o que mais pesa no tempo do modelo) |
| `/api/ai/chat` transmite NDJSON (`status`, `text`, `reset`, `done`) | a tela mostra o que a IA está fazendo e o texto enquanto é escrito |
| Catálogo e localidades em cache de 60 s; consultas do agente em paralelo | menos idas ao banco |
| Tempos por fase nos logs (`ai.timing`) e `dbMs` no `/api/health` | medir antes de otimizar |

Composição medida: modelo 5,8 s; ferramentas 4,3 s; preparação 2,5 s; gravação 0,8 s. A maior parte do tempo fora do modelo são idas ao banco a **126 ms cada**, porque o banco está em outra região que as funções. Com o banco na mesma região das funções (ou na VPS, junto da aplicação), o total esperado cai para ~6–7 s.

Testes locais do caminho com LLM sem chave de API: `node tests/mock-anthropic.mjs` (simula a API com transmissão) e `ANTHROPIC_BASE_URL=http://localhost:4010 ANTHROPIC_API_KEY=teste AI_PROVIDER=anthropic npm run dev`.

**Configuração:** `AI_PROVIDER=anthropic|demo-rules`, `AI_MODEL`, `ANTHROPIC_API_KEY`. Sem chave → modo demonstração, sinalizado na interface.

## 6. Segurança e LGPD

| Controle | Implementação |
|---|---|
| Senhas | bcrypt custo 12; mínimo 8 caracteres |
| Sessão | token de 256 bits; banco guarda só o hash; expira em 30 dias; revogada ao suspender usuário |
| Autorização | `requireUser(roles)` em toda página/ação privada; consultas sempre filtradas pelo dono (ex.: `consumer_id = usuário`) |
| CSRF | Server Actions do Next verificam origem; cookies SameSite=Lax |
| Rate limiting | login, cadastro, chat de IA, solicitações (app) + `limit_req` no Nginx |
| Cabeçalhos | CSP restritiva, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy |
| Open redirect | `next` aceita só caminhos internos |
| Enumeração de contas | mesma mensagem para e-mail inexistente e senha errada |
| Dados pessoais | CPF/CNPJ nunca exibido (mascarado no admin); telefone/e-mail do cliente só para o fornecedor após contratação confirmada (e vice-versa); IA não recebe dados sensíveis |
| Auditoria | `audit_logs` para login, cadastro, decisões de admin, propostas, aceites, cancelamentos |
| Consentimento | aceite de termos com data (`lgpd_consent_at`) e versão (`TERMS_VERSION` no `audit_logs`); 18+ declarado no aceite; marketing opcional e revogável em Minha conta |
| E-mail | código de 6 dígitos (15 min, 5 tentativas, hash SHA-256) para confirmar o endereço; `requireUser` manda contas não confirmadas para `/confirmar-email` quando há envio configurado; recuperação de senha por link de uso único (30 min, só hash no banco, encerra todas as sessões); links sempre com `APP_URL` (nunca o cabeçalho Host) |
| Direitos do titular | Minha conta (`/conta`): correção, consentimento, troca de senha, exportação JSON (`/api/conta/exportar`) e exclusão com anonimização (`anonymizeAccount`) |
| Prazos de guarda | `runRetention()` (1×/dia, após uma resposta ou pelo cron): visitantes 90 dias, sessões vencidas, códigos 30 dias, IP de auditoria após 12 meses |
| Backups | `pg_dump` diário, 14 dias locais + cópia externa criptografada (rclone) |

## 7. Infraestrutura na VPS

- **VPS sugerida para o MVP:** 2 vCPU, 4 GB RAM, 80 GB SSD (homologação + produção na mesma máquina, isoladas por projeto Compose, banco e volume próprios). Ao passar de ~5 mil usuários/dia, separar o banco.
- **Ambientes:** desenvolvimento (local, seed demo), homologação (`homolog.` com senha e `noindex`, porta 3101) e produção (porta 3100). Variáveis em `.env.staging` / `.env.production` (fora do git).
- **Fluxo de atualização:** `scripts/deploy.sh staging` → validar → `scripts/deploy.sh production` (pede confirmação e faz backup antes). Migrações rodam no serviço `migrate` antes do `app` subir.
- **Monitoramento:** `/api/health` (app + banco) em serviço de uptime externo; logs JSON com rotação no Docker; alertas de disco/memória do provedor da VPS. Fase 2: Sentry para erros e painel de custo de IA.
- **SSL e domínio:** certbot no Nginx; redirecionamento 80→443; HSTS.
- **Regras operacionais:** seed demo é bloqueado com `APP_ENV=production`; nenhuma operação destrutiva em produção sem autorização registrada.

### 7.1 Netlify + Neon: bancos de produção e de prévia (desde 01/12/2026)

- **Produção:** site na Netlify (branch `main`) e banco no Neon. A Netlify roda `npm run build:netlify`: `db:guard check` → migrações → seed só se vazio → `db:guard mark` → build.
- **Marca de produção:** o build de produção grava `app_meta.environment = production` no banco. Um build de prévia (deploy preview / branch deploy) que encontrar essa marca **para antes de migrar**, com a explicação no log. Exceção consciente: `ALLOW_PREVIEW_ON_PRODUCTION_DB=1` (não recomendado).
- **Banco das prévias (passo a passo):**
  1. Neon → projeto do Planfest → Branches → **New branch** `preview`, a partir de `main`, de preferência **schema-only** (sem copiar dados pessoais de produção). Se criar com dados, rode a remoção de dados reais antes de usar.
  2. Copie a connection string da branch `preview` (com `-pooler` e `sslmode=require`).
  3. Netlify → Project configuration → Environment variables → `DATABASE_URL` → **Edit** → valores por contexto: *Production* = banco `main`; *Deploy Previews* e *Branch deploys* = branch `preview`. Faça o mesmo com `APP_ENV` (`production` × `staging`).
  4. Na prévia, o build aplica as migrações do PR na branch `preview` e cria os dados de demonstração se ela estiver vazia. Produção só muda quando o PR é mesclado.
- **Plano do Neon para produção:** o plano Free funciona, mas o banco hiberna após 5 min sem uso (a 1ª requisição depois disso demora alguns segundos), a restauração cobre só 6 horas e não há SLA. Para divulgar, o recomendado é o **Launch** (cobrado por uso, sem mínimo; restauração de até 7 dias; hibernação pode ser desligada). Região (decisão de 01/12/2026: tudo em São Paulo): banco Neon em `aws-sa-east-1` e funções da Netlify em `gru` (São Paulo). A escolha de região das funções exige plano pago da Netlify; enquanto o site estiver no plano gratuito as funções rodam em Ohio e cada consulta ao banco atravessa o continente.
- **Conexão:** use a URL com `-pooler` (PgBouncer); `src/server/db/index.ts` já desliga prepared statements nesse caso e abre 1 conexão por função.

### 7.2 Envio de e-mails (código de confirmação e recuperação de senha)

Sem uma destas configurações o site não envia e-mails: a confirmação fica desligada e "Esqueci minha senha" responde normalmente, mas nada chega.

- **Gmail (rápido, sem domínio próprio; até ~500 e-mails/dia):** na conta Google, ative a verificação em duas etapas e crie uma *senha de app* (Conta Google → Segurança → Senhas de app). Na Netlify (contexto Production; repita em Deploy Previews se quiser testar lá): `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER=<seu Gmail>`, `SMTP_PASS=<senha de app>` (marcar como secreta). O remetente vira o próprio Gmail.
- **Domínio próprio (recomendado para divulgar):** registre o domínio (ex.: registro.br), crie conta na Resend, verifique o domínio (registros SPF/DKIM no DNS) e defina `RESEND_API_KEY` (secreta) e `MAIL_FROM=Planfest <nao-responda@seudominio.com.br>`. Sem `MAIL_FROM`, a Resend só entrega no e-mail do dono da conta.
- **Conferir:** Administração → Lançamento → "Enviar e-mail de teste" mostra o erro do provedor, se houver. Links dos e-mails usam `APP_URL` ou, na Netlify, o endereço principal do site.
- "Esqueci minha senha" só envia para contas **ativas e reais** (contas demo e suspensas não recebem).

### 7.3 Chave da IA em produção

- Sem `ANTHROPIC_API_KEY` própria, a Netlify injeta a do **AI Gateway** (`ANTHROPIC_API_KEY` + `ANTHROPIC_BASE_URL`) e o SDK usa sozinho: a IA funciona, mas o custo sai dos **créditos da Netlify** (plano gratuito: 300 créditos/mês, US$ 1 = 180 créditos), os mesmos que pagam os deploys (15 créditos cada). Créditos esgotados param o site.
- Recomendado ao divulgar: chave própria da Anthropic (console.anthropic.com, créditos pré-pagos e limite de gasto) em `ANTHROPIC_API_KEY` (secreta) na Netlify. Com ela definida, a Netlify deixa de injetar a do gateway.

## 8. Caminho de escala

1. Rate limiting e sessões em Redis (necessário ao rodar mais de uma instância).
2. Busca geográfica no banco com PostGIS (hoje: filtro em memória sobre até 500 candidatos — suficiente para milhares de fornecedores por praça).
3. Fila (BullMQ/Redis) para e-mail/WhatsApp, recálculo de métricas e calibração de estimativas.
4. Armazenamento de imagens em S3 compatível + CDN.
5. Cidade como dimensão do catálogo (multi-praça); réplicas de leitura do Postgres.
6. Pagamentos: tabela `transactions` já modelada (PAYMENT, PAYOUT, PLATFORM_FEE, REFUND, SUBSCRIPTION) com `external_id` único para idempotência de webhooks.
