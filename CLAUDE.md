# CLAUDE.md — instruções permanentes do projeto Planfest

Marketplace de serviços para festas e eventos com consultora de planejamento por IA. Praça piloto: Região Metropolitana do Rio de Janeiro. Idioma do produto, dos textos e da documentação: **português do Brasil**. Código (nomes de variáveis, tabelas, enums) em inglês.

## Princípios inegociáveis

1. **A IA nunca inventa** fornecedores, preços de fornecedor, avaliações, disponibilidade ou dados de mercado. Fornecedor só é recomendado se vier de `searchProviders` (ferramenta `buscar_fornecedores`).
2. **Números do planejamento vêm do servidor** (`computePlan`), nunca do texto do modelo, e são sempre rotulados como **estimativa**.
3. **Estimativa ≠ solicitação ≠ proposta ≠ reserva ≠ contratação confirmada.** Toda mudança de estado passa por `src/lib/quote-rules.ts` + `src/server/services/quotes.ts`. Não crie atalhos que pulem estados.
4. **Nada financeiro fictício apresentado como real.** O MVP não processa pagamentos; não grave em `transactions` até a integração real (Fase 4).
5. **Dados de demonstração sempre identificados** (`is_demo = true` + selo "Demonstração"). O seed é bloqueado em produção.
6. **Segurança antes de velocidade:** toda página/ação privada chama `requireUser(roles)` e filtra pelo dono; entradas validadas com zod; nada de dados pessoais em URL; CPF/CNPJ nunca público.
7. **Produção é sagrada:** nenhuma operação destrutiva, migração manual ou deploy em produção sem autorização explícita do fundador. Produção = Netlify (branch `main`); valide antes no deploy preview do PR.
8. **Decisões estratégicas** (modelo de cobrança, mudança de stack, nova praça) → apresentar alternativas e pedir aprovação.

## Stack e comandos

- Next.js 16 (App Router, `src/proxy.ts` em vez de middleware; `params`/`searchParams`/`cookies()` são assíncronos), React 19, TypeScript, Tailwind 4.
- PostgreSQL 16 + Drizzle ORM. Schema em `src/server/db/schema.ts`; migrações em `drizzle/`.
- IA: `src/server/ai/` — `PlannerEngine` (Anthropic ou `RulesEngine` demo), prompts versionados em `prompts.ts` (`PROMPT_VERSION`), ferramentas em `tools.ts`.

```bash
cp .env.example .env            # ajuste DATABASE_URL; sem ANTHROPIC_API_KEY a IA roda em modo demonstração
npm install
npm run db:migrate && npm run db:seed
npm run dev                     # http://localhost:3000  (logins demo: senha planfest123)
npm run typecheck && npm test && npm run build
python3 tests/e2e.py            # E2E (servidor rodando + seed)
python3 scripts/financial_model.py   # modelo financeiro
```

Mudou o schema? `npm run db:generate` (gera SQL em `drizzle/`), revise o SQL, rode `npm run db:migrate`. Nunca edite migrações já aplicadas.

## Convenções

- Dinheiro em **centavos** (`integer`). Converta com `reaisToCents` / exiba com `formatBRL`.
- Rótulos de status em `src/lib/format.ts`; badges em `src/components/status.tsx`.
- Server Actions em `actions.ts` por área; só exporte funções que podem ser chamadas pelo cliente (helpers vão para `src/server/services`).
- Componentes visuais em `src/components/ui.tsx`. Paleta: tinta `ink` #2A1846, ação `pitanga` #E5384F, destaque `maracuja` #FFC23D, confirmado `folha` #0F8A68. Fontes: Bricolage Grotesque (títulos) e Figtree (texto). Sem caixa alta em rótulos, sem gradientes decorativos.
- Textos de interface: frases curtas, voz ativa, o botão diz o que acontece ("Enviar proposta"), erros dizem como resolver.
- **Todo texto de interface é bilíngue**: `t("português", "English")` (servidor: `getT()`; cliente: `useLang()`). Mensagens de `?ok=`/`?erro=` ficam em português e ganham tradução em `src/lib/messages-en.ts`. Categoria nova? Acrescente o nome em inglês em `CATEGORY_EN`.
- Um fornecedor atua em **até 3** categorias (`MAX_PROVIDER_CATEGORIES`); a IA usa Claude Haiku 5.5 e cada cliente tem 3 mensagens (ver `docs/REGRAS_DE_NEGOCIO.md`).
- Visibilidade pública de fornecedor: sempre `publicProviderWhere()` (aprovado **e** dono ativo) — nunca só `status = 'APPROVED'`.
- Formulários não podem perder o que foi digitado em caso de erro: use `KeepForm` (ações com `useActionState`) ou `StatefulForm` (ação devolve `{ error }`). Não use `?erro=` em formulários longos — mudar a query string remonta a página.
- Local do fornecedor é livre dentro do estado do RJ (`resolveProviderLocation`; estados aceitos em `PROVIDER_UFS`; municípios do IBGE em `src/server/data/`); listas do cliente e IA usam só `locations.curated = true` (`getActiveLocations`).
- Fotos e documentos de fornecedor ficam em `provider_media` (bytea) e são servidos por `/api/midia/{id}`; nunca carregue a coluna `bytes` em listagens.
- Valores em reais no texto da IA passam por `stripUnbackedAmounts` (só valores do servidor ou da pessoa). Verba por serviço nunca abaixo do mínimo estimado (`allocateBudget`).
- A assistente de IA exige conta (desde 04/12/2026): `/api/ai/chat` recusa visitante (`AI_LOGIN`) e e-mail não confirmado (`AI_VERIFY`); `/planejar` mostra o convite de cadastro e devolve o texto após o login. Saldo de mensagens é por origem da conversa (`origin_anon_key`): conversas antigas de visitante mantêm o saldo de visitante após o login.
- Sem campos de WhatsApp/Instagram: a conversa cliente ↔ fornecedor fica nas mensagens da solicitação; a conversa admin ↔ fornecedor fica em `provider_admin_messages` (`src/server/services/admin-messages.ts`).
- Fornecedor: endereço com CEP (privado) e cidades atendidas (`provider_coverage`) obrigatórios desde 19/12/2026 (`src/server/services/provider-profile.ts`); com cidades informadas, a busca usa só elas (não o raio).
- Página do evento (`/painel/paginas`, convite em `/convite/{token}` — link único da festa ou link pessoal): respostas pelo link ficam aguardando aprovação do anfitrião; modelos por tipo de festa em `src/lib/site-templates.ts`; sem vídeos (removidos em 28/12/2026); fotos sempre à vista para o anfitrião; presentes só por Pix direto ao anfitrião (`src/lib/pix.ts`) com comprovante anexado (`contribution_receipts`, nunca carregar `bytes` em listagens); nunca grave em `transactions` nem cobre taxa sem pagamento integrado.
- E-mail: envio só por `sendMail` (`src/server/email.ts`; Resend ou SMTP; `MAIL_OUTBOX_DIR` nos testes). Links em e-mails sempre com `appBaseUrl()` (APP_URL), nunca com o cabeçalho Host. Códigos e tokens só como hash (`email_tokens`). Conta com e-mail não confirmado não passa de `requireUser` quando há envio configurado.
- LGPD: dados novos coletados → atualize `/privacidade` (finalidade, base legal, prazo), `exportUserData` e `anonymizeAccount` (`src/server/services/account.ts`) no mesmo commit. Mudou termos/política? Troque `TERMS_VERSION`. Identificação do controlador vem de `LEGAL_*` (`src/lib/legal.ts`). Revisão em `docs/REVISAO_JURIDICA_LGPD.md`.
- Banco: o build de produção marca o banco (`app_meta`) e `scripts/db-guard.ts` impede prévias de migrar nele; prévias usam a branch `preview` do Neon (`docs/ARQUITETURA_TECNICA.md` §7.1).
- Segurança: redirecionamentos só com `safeInternalPath`; limites com `rateLimit` (banco, assíncrono); IP do cliente só por `clientIp()`; POST em rotas de API confere `sameOrigin`. Rode `tests/security_test.py` ao mexer em autenticação, uploads ou rotas.
- Dados demo: nunca em produção; removidos em Administração → Lançamento (`purgeDemoData`).
- **Mobile first (abaixo de 768px a interface é de aplicativo):** barra inferior por perfil em `src/components/app-nav.tsx` (5 destinos + menu "Mais"; contadores de `navBadges`); folhas inferiores com `ResponsiveSheet`/`SheetTrigger` (`mobile-sheet.tsx` — mesmo DOM no desktop, sem duplicar formulários); ação principal ao alcance do polegar com `MobileActionBar`; abas roláveis com `ScrollTabs` (`mobile-ui.tsx`); tabelas viram cards com `class="table-cards"` + `data-label` nas células. Elementos fixos/aderentes usam `var(--tabbar-h)` e `var(--header-h)`. Alvos de toque ≥ 44px e campos com 16px no celular (o iOS dá zoom abaixo disso). Ajustes só de celular usam `max-md:` para não mexer no desktop. Teste em 390px: `python3 tests/e2e_mobile.py`.
- Alterou comportamento da IA? Crie nova `PROMPT_VERSION` e rode a avaliação de `docs/PLANO_DE_TESTES.md` §3. As respostas mal avaliadas pelas pessoas (Administração → Assistente de IA) são a fonte para as próximas versões.
- Novas regras de negócio: atualize `docs/REGRAS_DE_NEGOCIO.md` no mesmo commit.

## Documentação

`docs/` contém visão do produto, proposta de valor, modelo de negócios, mercado, concorrentes, go-to-market, plano financeiro, roadmap, arquitetura, regras de negócio e plano de testes. Dados de mercado sempre com fonte e data; hipóteses marcadas como tal.

## Pendências conhecidas

- Código do protótipo original (Lovable "Festança") não foi importado: o repositório GitHub `Festan-a` estava vazio. Para portar componentes, conectar o projeto Lovable ao GitHub.
- Login Google, notificações por e-mail das solicitações, pagamentos: ver `docs/ROADMAP_DE_CRESCIMENTO.md`.
- Termos e privacidade revisados em 01/12/2026 (`docs/REVISAO_JURIDICA_LGPD.md`); falta validação de advogado e o preenchimento de `LEGAL_*`, DPAs e ECA Digital (seção 3 do documento).
