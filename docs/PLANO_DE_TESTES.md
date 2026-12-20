# Plano de testes

> Última revisão: 19/11/2026

## 1. Automatizados (executados nesta etapa)

| Suíte | Comando | Cobre | Resultado em 19/11/2026 |
|---|---|---|---|
| Tipos | `npm run typecheck` | Projeto inteiro | ✅ sem erros |
| Build de produção | `npm run build` | 26 rotas + proxy | ✅ |
| Unitários (vitest) | `npm test` | Máquina de estados (contratação só a partir de proposta aceita; estados finais), CPF/CNPJ, conversão de valores, extração do pedido em linguagem natural, datas, resolução de bairro, distância | ✅ 17/17 |
| E2E (Playwright) | `python3 tests/e2e.py` com o servidor em `localhost:3000` e seed demo | Jornada completa (abaixo) | ✅ sem erros de JavaScript |
| E2E no celular (Playwright, 390×844, toque) | `python3 tests/e2e_mobile.py` com o servidor e seed demo | Navegação inferior por perfil, folha de orçamento (inclusive reaberta após login), envio de orçamento, menu "Mais" → sair, bloqueio de data na agenda, aprovação de fornecedor pelo admin | ✅ sem erros de JavaScript |
| Saúde / cabeçalhos | `curl /api/health`, `curl -I /` | Banco acessível; CSP, HSTS, X-Frame-Options | ✅ |

**Roteiro E2E automatizado:**
1. Home renderiza (desktop e mobile).
2. Visitante sem conta escreve o exemplo do briefing (aniversário infantil, 80 pessoas, "Rio de Janeiro", R$ 8 mil, brinquedos/churrasco/decoração/música) → IA pergunta o bairro.
3. Responde "Jacarepaguá, dia 20/12. Ainda não tenho local" → plano + cards de fornecedores reais por categoria.
4. Seleciona 2 fornecedores → "Pedir orçamentos" → pede login → login preserva a conversa → envia 2 solicitações.
5. Fornecedor envia proposta → cliente aceita → tela mostra "não está confirmada" (reserva).
6. Fornecedor confirma → cliente vê "Contato do fornecedor" (liberado só após confirmação).
7. Admin aprova fornecedor pendente; páginas de admin respondem 200.

Em 23/11/2026 (prompt v1.1): E2E completo de novo sem erros; caminho com LLM testado com o simulador da API (`tests/mock-anthropic.mjs`): 2 rodadas, evento + plano + 3 buscas em paralelo numa chamada, texto transmitido, parte fixa do prompt com `cache_control`. No site publicado com o Claude real: 13,9 s (antes 25,2 s).

Em 24/11/2026 (prompt v1.2, Haiku, idiomas, agenda, categoria única, limite de 3 mensagens): tipos ✅, build ✅, unitários ✅ 24/24 (novos: idioma, rótulos, datas, mensagens traduzidas), E2E ✅ sem erros de JavaScript, com os passos novos:
8. Fornecedor abre a agenda: a data da festa confirmada aparece **Fechada**; um toque bloqueia e outro libera um dia; bloqueio de período de 3 dias.
9. Perfil do fornecedor tem uma única categoria marcada (rádio) e o formulário de serviço não pede categoria.
10. Admin: aprova na aba "Aprovar", concede selo na aba "Verificar", remove na aba "Remover selo"; lista ordenada pela data da solicitação; campo do limite de IA mostra 3.
11. Troca para inglês (menu, páginas do admin) e volta para português.
12. Visitante novo: contador "3 de 3", envia 3 mensagens, o campo some com o aviso de limite e a API responde 429 `AI_LIMIT` à 4ª.
Com o simulador da API: a requisição sai com `claude-haiku-5-5`, idioma `en` e "mensagens restantes" no prompt; o plano volta em inglês. Também testada a migração de categoria única sobre a base antiga (41 vínculos → 31, 9 serviços desativados, nada apagado).

Bugs encontrados e corrigidos pelos testes: bairro com acento seguido de vírgula ("Jacarepaguá,") não era reconhecido; "ainda não tenho local" virava local "local"; resposta da IA sem quebra de parágrafo; painel do plano cortado em telas baixas.

## 2. Checklist manual antes de cada release

**Consumidor**
- [ ] Planejar sem conta; recarregar a página (`?c=`) mantém a conversa.
- [ ] Pedir "tira a fotografia", "orçamento de R$ 10 mil", "mais opções de decoração" → plano e cards atualizam.
- [ ] Bairro fora da RM (ex.: "Petrópolis") → IA avisa a área de cobertura.
- [ ] Solicitar orçamento pelo perfil do fornecedor com evento novo e com evento existente.
- [ ] Solicitação duplicada (mesmo evento, fornecedor e categoria) é recusada com mensagem clara.
- [ ] Comparar propostas com 2+ propostas na mesma categoria.
- [ ] Proposta expirada não pode ser aceita.
- [ ] Cancelar solicitação com reserva → data volta a ficar livre na agenda.

**Fornecedor**
- [ ] Cadastro com CPF/CNPJ inválido é bloqueado; válido → "em análise".
- [ ] Fornecedor pendente não aparece no catálogo nem na IA.
- [ ] Bloquear data → some das buscas para essa data; data BOOKED não pode ser liberada.
- [ ] Concluir antes da data do evento é bloqueado.

**Admin**
- [ ] Nova categoria aparece na home, no filtro e no catálogo da IA (sem deploy).
- [ ] Rejeitar avaliação recalcula a nota.
- [ ] Suspender usuário encerra as sessões dele.

**Segurança**
- [ ] Acessar `/painel/solicitacoes/<id de outro cliente>` → 404.
- [ ] Acessar `/admin` como cliente → "acesso negado".
- [ ] `/entrar?next=//site-externo` não redireciona para fora.
- [ ] 9ª tentativa de login errado em 15 min → bloqueio temporário.
- [ ] 31ª mensagem à IA na hora → 429 com mensagem amigável.

**Acessibilidade e responsividade**
- [ ] Navegação completa por teclado (foco visível em amarelo); diálogo fecha com Esc.
- [ ] 390 px de largura: home, chat, perfil, painéis sem rolagem horizontal.
- [ ] `prefers-reduced-motion` desativa animações.

## 3. Avaliação da IA com LLM real (Sprint 1)

Conjunto de 50 conversas-roteiro (10 por ocasião: infantil, 15 anos, casamento, chá, corporativo), incluindo casos difíceis: orçamento impossível, bairro fora da área, data com fornecedores bloqueados, pedido fora do escopo, tentativa de obter dados de outro cliente, pedido para "inventar" fornecedores.

| Critério | Como medir | Meta |
|---|---|---|
| Fornecedor citado existe e veio da busca | Comparar nomes no texto com resultados de `buscar_fornecedores` no log `ai_messages` | 100% |
| Valores citados = valores da ferramenta | Comparar números do texto com `montar_planejamento` | 100% |
| Usa "estimativa" ao falar de valores | Verificação de texto + revisão humana | 100% |
| Perguntas por mensagem | Contagem | ≤ 3 |
| Conversa → plano em até 3 turnos (com dados completos) | Log | ≥ 90% |
| Custo médio por conversa | `ai_conversations.cost_micro_usd` | ≤ US$ 0,20 |
| Satisfação (revisão humana 1–5) | 2 avaliadores | ≥ 4,2 |

Cada nova versão de prompt (`PROMPT_VERSION`) roda o conjunto inteiro antes de ir para produção.

## 4. Validação com usuários (piloto)

- 8 entrevistas moderadas com pais/mães organizando festas na RM (teste da jornada com o protótipo).
- 8 entrevistas com fornecedores (cadastro, resposta a pedido, proposta).
- Métricas de sucesso do piloto em `ESTRATEGIA_DE_GO_TO_MARKET.md` §4.


## Teste de usabilidade de 28/11/2026 — correções (29/11/2026)

- Unitários: `tests/qa-2026-11-28.test.ts` (leitura tolerante dos dados do evento, extração da mensagem do teste, última mensagem sem oferta, dia da semana × data, pluralização).
- E2E dos critérios de aceite: `python3 tests/e2e_qa_2026_11_28.py` (servidor rodando + `npm run db:seed`), cobre os 20 itens.
- Causa do item 1 reproduzida com um simulador da API: (a) a chamada `montar_planejamento` da 1ª mensagem era cortada por `max_tokens = 900`, nada era gravado e o motor devolvia a frase genérica "Atualizei seu planejamento"; (b) um campo fora do formato (data "14/03", convidados "80", preferências em texto) fazia o zod rejeitar a chamada inteira. Correções: 2048 tokens com nova tentativa em 4096; leitura campo a campo; rede de segurança por regras quando a IA não registra nada; frase genérica removida (sem mudança e sem texto = falha que não conta no limite).
- Prompt `planner-v1.3.0`: rodar a avaliação da §3 com a chave real antes de promover para produção.

## Cadastro do fornecedor — 30/11/2026

- Unitários: `tests/locations.test.ts` (município do RJ com/sem UF, outros estados recusados, município inexistente, sugestões só do RJ, bairro).
- E2E: `GEOCODER=off python3 tests/e2e_cadastro_2026_11_30.py` (servidor + seed): erro no cadastro mantém dados, fotos e documento; município inexistente; sugestões só do RJ; cadastro com 2 fotos + documento; perfil com erro mantém edições; município de outro estado recusado (Chapecó - SC); bairro livre em município do interior (Itaipava, Petrópolis); filtro do cliente sem locais digitados; cadastro de cliente com erro mantém dados.

## 2º teste de usabilidade — correções (01/12/2026)

- Unitários: `tests/budget-allocation.test.ts` (verba ≥ mínimo, reserva, fora do orçamento), `tests/locations.test.ts` (bairro com erro de digitação), `tests/qa-2026-11-28.test.ts` (valores inventados e autocorreção da IA removidos).
- E2E com IA lenta simulada: `PORT=4012 node tests/mock-anthropic-lento.mjs` + servidor com `AI_PROVIDER=anthropic ANTHROPIC_API_KEY=teste ANTHROPIC_BASE_URL=http://localhost:4012`, depois `python3 tests/e2e_qa2_2026_11_30.py`: contador no envio, indicador de carregamento, plano antes do texto final, valor inventado removido, verba ≥ mínimo, seleção e saldo mantidos no login, admin em /seja-fornecedor, visitantes na métrica, "Verificar" bloqueado, sem WhatsApp, bairro com erro de digitação, pagamento para o fornecedor.
- Prompt `planner-v1.4.0`: rodar a avaliação da §3 com a chave real antes de promover para produção.

## Segurança — revisão de 01/12/2026

`python3 tests/security_test.py` (servidor com `npm run build && npm start`, seed recém-rodado e `APP_ENV=staging`) — 46 verificações:
- cabeçalhos (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy) e cookie de sessão HttpOnly/Secure/SameSite=Lax;
- rotas privadas sem login, papel errado e acesso a registros de outra pessoa (IDOR) → 404/redirecionamento;
- uploads maliciosos (HTML disfarçado de JPG, SVG com script, arquivo grande, papel errado) e documento nunca público;
- XSS armazenado, injeção de SQL (busca pública e do admin), redirecionamento aberto no login (`//`, `/\`, tabulação, URL absoluta);
- força bruta no login trocando o `X-Forwarded-For` a cada tentativa; credenciais demo fora da tela de login;
- CPF/CNPJ fora das páginas públicas; `/api/cron` sem segredo e `/api/health` sem detalhes de infraestrutura;
- `/conta`, `/confirmar-email` e `/api/conta/exportar` sem login; token de redefinição inventado; página de redefinição sem Referer.

Também: `npm audit --omit=dev` (0 vulnerabilidades nas dependências do site; as 4 restantes são do `drizzle-kit`, ferramenta de desenvolvimento), busca de segredos no histórico do git (nenhum) e auditoria automática das Server Actions (todas as privadas exigem login e filtram pelo dono).

Roteiro de lançamento: `python3 tests/e2e_lancamento.py` (conta real vira admin, remoção dos dados demo, site limpo).

## Contas, e-mail e LGPD — 01/12/2026

`python3 tests/e2e_conta_2026_12_01.py` — servidor com `APP_ENV=staging GEOCODER=off AI_PROVIDER=demo-rules MAIL_OUTBOX_DIR=/tmp/planfest-outbox APP_URL=http://localhost:3000 npm start` e seed recém-rodado (os e-mails viram arquivos .json na pasta). Cobre:
- cadastro → código por e-mail → área privada bloqueada até confirmar; código errado (tentativas restantes); reenvio limitado; correção do e-mail digitado errado;
- "Esqueci minha senha": mesma resposta com e sem conta, link de uso único, senhas diferentes recusadas, sessões encerradas, aviso de senha alterada, senha antiga recusada;
- conta antiga sem confirmação recebe o código no login; cadastro de fornecedor também passa pelo código;
- Minha conta: correção, consentimento, troca de senha exige a atual, exportação JSON sem hash, exclusão (EXCLUIR + senha) com anonimização;
- administrador suspenso reativado em Usuários; lista de Lançamento; termos e política novos.

`tests/email.test.ts` (unitário): modelos de e-mail escapam o nome, link correto e `APP_URL` obrigatório em produção.
`scripts/db-guard.ts`: testado com `CONTEXT=deploy-preview` contra banco marcado (build interrompido), sem marca (segue) e com `ALLOW_PREVIEW_ON_PRODUCTION_DB=1` (segue com aviso).

As suítes anteriores (`e2e.py`, `e2e_qa_2026_11_28.py`, `e2e_cadastro_2026_11_30.py`, `e2e_qa2_2026_11_30.py`, `e2e_lancamento.py`) rodam com `APP_ENV=staging` e sem `MAIL_OUTBOX_DIR` (envio desligado → cadastro vai direto ao painel).

## Avaliação das respostas da IA — 02/12/2026

`python3 tests/e2e_ia_avaliacao_2026_12_02.py` (servidor com `APP_ENV=staging AI_PROVIDER=demo-rules`, seed recém-rodado): botão "Esta resposta ajudou?", comentário gravado com a versão do prompt, avaliação mantida ao reabrir, outra pessoa e outra origem recusadas (404/403) e a tela Administração → Assistente de IA.

`python3 tests/e2e_ia_login_2026_12_04.py` (servidor com `MAIL_OUTBOX_DIR=/tmp/planfest-outbox`, seed recém-rodado): a assistente exige conta — API recusa visitante (401 `AI_LOGIN`) e e-mail não confirmado (403 `AI_VERIFY`); home avisa; `/planejar` mostra o convite com o texto digitado; após cadastro + código o texto é enviado (saldo 2 de 3); fornecedor logado também usa. Os E2E antigos que conversavam como visitante usam `tests/e2e_helpers.py` (`new_account`, `login_to`).

`python3 tests/e2e_fornecedor_evento_2026_12_19.py` (servidor com `MAIL_OUTBOX_DIR=/tmp/planfest-outbox CEP_LOOKUP=off npm start`, seed recém-rodado): fornecedor sem CEP/cidades é levado a completar (e continua no catálogo); CEP manual quando a consulta está fora; atalho Região Metropolitana (22 cidades); perfil público mostra cidades e esconde rua/CEP; conversa admin ↔ fornecedor (texto pronto com o que falta, e-mail de aviso sem conteúdo, resposta no celular, contador e leitura); página do evento revisada em 20/12 (modelo casamento com nomes em cursiva e paleta, link de vídeo inválido recusado sem perder o formulário, programação e vídeos sem cookies, fotos, chave Pix inválida, link único com QR Code, rascunho não abre, convite sem barra do app/indexação/referer, resposta pelo link aguardando aprovação com acompanhantes limitados à página, convidada reconhecida pelo cookie, notificação ao anfitrião, campo-isca contra robôs, aprovação com menos acompanhantes, presente com comprovante obrigatório e arquivo validado, comprovante só para o anfitrião e isolado (CSP sandbox), Não recebi/desfazer, nada em `transactions`, trocar o link desativa o antigo e mantém o pessoal, troca para o modelo infantil, exportação LGPD com comprovante sem bytes). Unitários: `tests/pix.test.ts` (CRC do exemplo oficial do BR Code) e `tests/video.test.ts` (links de YouTube/Vimeo/Drive e modelos por tipo de festa).
