# Regras de negócio

> Última revisão: 29/11/2026 (correções do teste de usabilidade de 28/11/2026). Fonte da verdade no código: `src/lib/quote-rules.ts` (estados) e `src/server/services/quotes.ts` (operações).

## 1. Vocabulário (nunca confundir)

| Termo | O que é | Compromisso |
|---|---|---|
| **Estimativa** | Faixa de custo calculada pela Planfest para um serviço no planejamento | Nenhum. Sempre rotulada "estimativa de referência" |
| **Solicitação de orçamento** | Pedido do cliente a um fornecedor, para um evento e uma categoria | Nenhum |
| **Proposta** | Valor, itens inclusos, condições e validade enviados pelo fornecedor | Vale até a validade; o fornecedor pode substituí-la |
| **Reserva** | Cliente aceitou a proposta; aguardando o fornecedor confirmar (`booking = PENDING_CONFIRMATION`) em até **48 h** | Unilateral |
| **Contratação confirmada** | Fornecedor confirmou a reserva (`booking = CONFIRMED`) | Bilateral; data bloqueada na agenda; contatos liberados |
| **Concluída** | Fornecedor marcou o serviço como prestado após a data do evento | Libera avaliação |

## 2. Papéis

- **Cliente (CONSUMER):** planeja, pede orçamentos, aceita/recusa propostas, cancela, avalia, reclama.
- **Fornecedor (PROVIDER):** um usuário administra um fornecedor no MVP; responde solicitações, envia propostas, confirma/libera reservas, conclui serviços, gerencia perfil/agenda.
- **Administrador (ADMIN):** aprova/rejeita/suspende fornecedores, concede selo de verificado, modera avaliações, gerencia categorias e usuários, trata reclamações.
- Uma conta tem um único papel. Para ser cliente e fornecedor, usam-se e-mails diferentes (revisar na Fase 2).

## 3. Máquina de estados da solicitação

```
NEW ──► IN_REVIEW ──► AWAITING_INFO ◄──┐
 │  \        │  \          │           │
 │   \       │   ▼         ▼           │
 │    └────► QUOTED ◄──────┘ ──────────┘
 │             │ (cliente aceita proposta)
 │             ▼
 │      PROPOSAL_ACCEPTED ──(fornecedor confirma)──► BOOKED ──(após a data)──► COMPLETED
 │             │                                       │
 ▼             ▼                                       ▼
DECLINED   CANCELLED (fornecedor libera / cliente cancela)   CANCELLED
```

| De | Para | Quem | Condição / efeito |
|---|---|---|---|
| NEW, IN_REVIEW | AWAITING_INFO | Fornecedor | Envia pergunta (mensagem tipo INFO_REQUEST); cliente notificado |
| AWAITING_INFO | IN_REVIEW | Cliente | Ao responder a mensagem |
| NEW, IN_REVIEW, AWAITING_INFO, QUOTED | QUOTED | Fornecedor | Envia proposta (valor > 0, validade futura). Proposta aberta anterior vira WITHDRAWN |
| QUOTED | PROPOSAL_ACCEPTED | Cliente | Aceita proposta SENT e não expirada → cria booking PENDING_CONFIRMATION; outras propostas abertas da mesma solicitação → REJECTED |
| PROPOSAL_ACCEPTED | BOOKED | Fornecedor | Confirma → booking CONFIRMED; data marcada BOOKED na agenda. Prazo: 48 h após o aceite (ver §3.1) |
| PROPOSAL_ACCEPTED | CANCELLED | Fornecedor | "Não posso atender" com motivo → booking CANCELLED |
| BOOKED | COMPLETED | Fornecedor | Só a partir da data do evento → booking COMPLETED; cliente convidado a avaliar |
| Qualquer não final | CANCELLED | Cliente | Com motivo opcional; reservas/contratações abertas canceladas e data liberada |
| NEW…QUOTED | DECLINED | Fornecedor | Motivo opcional; cliente notificado |

Estados finais (COMPLETED, CANCELLED, DECLINED) não aceitam mensagens nem transições. Transições inválidas lançam `BusinessRuleError`.

### 3.1 Prazo de confirmação da reserva (SLA)

- Ao aceitar uma proposta, a reserva ganha `confirm_by` = aceite + 48 h (`BOOKING_CONFIRM_HOURS` em `src/lib/quote-rules.ts`).
- O cliente vê o prazo na solicitação; o fornecedor vê "Confirmar até…" no painel e na oportunidade.
- Faltando 24 h: lembrete ao fornecedor. Prazo vencido: aviso ao fornecedor e ao cliente (pode aguardar ou cancelar e pedir a outro fornecedor). Cada aviso sai uma vez por reserva.
- Os avisos rodam depois das páginas (no máximo a cada 10 min por instância) e, na VPS, por `GET /api/cron/lembretes` com `Authorization: Bearer $CRON_SECRET`.
- Depois do aceite, "Cancelar" fica recolhido ("Precisa desistir?"), exceto com o prazo vencido.

### 3.2 Pagamento

- Nesta fase a Planfest **não processa pagamentos**. Cliente e fornecedor combinam sinal e forma de pagamento pelas mensagens da solicitação, depois da contratação confirmada; o fornecedor deve escrever as condições na proposta. O aviso aparece para o cliente a partir do orçamento enviado e para o fornecedor desde o pedido novo; a IA dá a mesma orientação.

**Primeira resposta:** qualquer ação do fornecedor (análise, pergunta, proposta, mensagem, recusa) registra `first_response_at` — base da taxa de resposta usada no ranking.

## 4. Busca e recomendação

1. Só fornecedores **visíveis** aparecem: cadastro `APPROVED` **e** conta do usuário dono `ACTIVE` (`publicProviderWhere` em `src/server/services/providers.ts`). Vale para catálogo, busca, IA, contagens de categoria da home, página pública e criação de solicitações. Categoria sem fornecedor visível aparece na home como "em breve".
2. Região: atende se o bairro do evento está nas áreas atendidas ou é o bairro base; **se o fornecedor informou as cidades atendidas (desde 19/12/2026), vale só essa lista** (município do evento ∈ `provider_coverage`); cadastros antigos sem cidades continuam pelo raio (Haversine, km). Sem bairro informado, não filtra.
3. Data: exclui fornecedores com a data bloqueada (BLOCKED) ou ocupada (BOOKED).
4. Capacidade: exclui se `max_guests` < convidados; avisa se `min_guests` > convidados.
5. Preço: compara o preço inicial com a verba sugerida da categoria (dentro, até 20% acima, acima); nunca exclui por preço.
6. Ordenação: nota com suavização bayesiana (35), proximidade relativa ao raio (20; com cidades atendidas, relativa a 60 km), verificado (15), taxa de resposta (15), aderência de preço (15).
7. Os motivos e alertas exibidos no card vêm exatamente desses critérios.
8. Planos pagos futuros podem dar destaque **somente identificado como patrocinado** e sem burlar os filtros 2–4.

## 5. Planejamento e estimativas

- A IA escolhe categorias e prioridades; o servidor calcula: `estimativa = R$/convidado × convidados + valor fixo` (parâmetros por categoria, editáveis no admin; sem parâmetros → R$ 500–2.000).
- Reserva para imprevistos: 8% do orçamento.
- Distribuição da verba: proporcional ao ponto médio da estimativa ponderado pela prioridade (1,0 / 0,85 / 0,7), arredondada a R$ 50.
- Alertas: mínimo dos essenciais > orçamento; mínimo total > orçamento; verba de item < 85% do mínimo estimado.
- Cada alteração gera nova versão do plano (`event_plans.version`).
- Substituições no modo demonstração: churrasco ou food truck substituem buffet; sítio substitui espaço; quem já tem local não recebe "espaço" no plano.

## 6. Fornecedores: cadastro, aprovação e verificação

- Cadastro exige CPF ou CNPJ com dígitos verificadores válidos, telefone, a **categoria principal**, **endereço da base com CEP** (rua, número, bairro, município), **cidades atendidas** e descrição (≥ 30 caracteres). Entra como `PENDING_REVIEW`.
- **Endereço com CEP e cidades atendidas** (desde 19/12/2026): o CEP preenche rua, bairro e município (`/api/cep`: ViaCEP, reserva BrasilAPI; `CEP_LOOKUP=off` desliga; se a consulta falhar, tudo é digitado à mão). Rua, número e CEP são **privados** (só o fornecedor e a administração veem); no catálogo aparecem bairro e município. As cidades atendidas são municípios do RJ (atalhos: Região Metropolitana — 22 municípios — e estado inteiro), no mínimo 1; a busca e a IA passam a usar essa lista no lugar do raio. Fornecedores já cadastrados sem endereço/CEP ou sem cidades são **levados à tela de completar o perfil ao abrir o painel e a agenda** (`needsCompletion`), mas **continuam no catálogo** enquanto isso (pelo raio antigo).
- **Conversa com a administração** (desde 19/12/2026): cada fornecedor tem uma conversa privada com a equipe (`provider_admin_messages`) em `/fornecedor/mensagens` ↔ `/admin/mensagens/{id}`, para pedir dados que faltam, conferir documentos e dar avisos. A tela do admin mostra o checklist do que falta (endereço, cidades, fotos, documento, preço) e propõe o texto do pedido. Cada mensagem gera notificação; o fornecedor recebe também um e-mail **sem o conteúdo** ("Nova mensagem da equipe"), no máximo um enquanto houver mensagem da equipe não lida. Contadores: "Mensagens" na navegação do admin (conversas com mensagem não lida) e do fornecedor. Até 2.000 caracteres por mensagem; 60 mensagens/hora por pessoa. Não substitui as mensagens da solicitação (cliente ↔ fornecedor).
- **Até 3 categorias por fornecedor** (desde 29/11/2026, a pedido do teste de usabilidade; antes era uma só): escolhidas no perfil (`MAX_PROVIDER_CATEGORIES`). O índice único de `provider_categories(provider_id)` foi removido na migração `0002`. Cada serviço pertence a uma das categorias do fornecedor; ao desmarcar uma categoria, os serviços dela são desativados (não apagados).
- **Sem WhatsApp/Instagram** (desde 01/12/2026): o cadastro e o perfil não pedem mais WhatsApp nem redes sociais. Cliente e fornecedor conversam pelas mensagens da solicitação, dentro da Planfest. Telefone e e-mail do fornecedor só aparecem ao cliente depois da contratação confirmada.
- **Bairro com erro de digitação**: se o bairro digitado for quase igual a um bairro já conhecido da mesma cidade (acentos, 1–2 letras trocadas, ou o começo inequívoco do nome — "Recreio" → "Recreio dos Bandeirantes"), o cadastro usa o bairro conhecido e avisa ("Bairro registrado como …").
- **Bairro e município livres, no estado do Rio de Janeiro** (desde 30/11/2026): no cadastro e no perfil o fornecedor digita o município — qualquer um dos **92 municípios do estado do RJ** (base do IBGE), com sugestões enquanto digita — e o bairro (texto livre). Municípios de outros estados são recusados com aviso ("Por enquanto, aceitamos fornecedores apenas no estado do Rio de Janeiro"). Abrir outro estado = acrescentar a UF em `PROVIDER_UFS` (`src/server/services/br-cities.ts`) — decisão de praça. Se o bairro coincidir com um da lista de referência da praça, esse local é reaproveitado; senão é criado um local `curated = false`, com as coordenadas do bairro (OpenStreetMap/Nominatim, melhor esforço) ou, se não for encontrado, do centro do município (`precision = CITY`). Locais digitados por fornecedores **não** entram nos filtros do cliente nem na interpretação da IA, que continuam usando a lista de referência da praça piloto. `GEOCODER=off` desliga a consulta ao Nominatim.
- **Fotos no cadastro**: o fornecedor já pode escolher até 8 fotos e o documento para o selo no próprio formulário de cadastro; os arquivos sobem logo depois de a conta ser criada.
- **Fotos**: até 8 por fornecedor (JPG/PNG/WebP, reduzidas no navegador para ≤ 1600 px), guardadas em `provider_media`. A primeira é a capa do card; todas aparecem na galeria do perfil público.
- **Documento para o selo**: PDF ou imagem (≤ 5 MB) enviado no perfil; visível só para o dono e o admin (`/api/midia/{id}`), nunca público.
- **Fila do admin** em `/admin/fornecedores`, por etapa e pela data da solicitação de cadastro (padrão: mais antigas primeiro; dá para inverter): **Aprovar** (aguardando aprovação) → **Verificar** (aprovados sem selo) → **Remover selo** (verificados) → suspensos e rejeitados (reativar).
- Aprovar = aparece no catálogo e na IA. Rejeitar/suspender = some imediatamente.
- **Verificado** só após o admin conferir documento e contato: na aba "Verificar" ele abre o documento enviado e precisa marcar "Conferi…" antes de conceder o selo (registrado na auditoria). O selo é exibido em cards e perfil; "Não verificado" também é exibido (transparência).
- O documento nunca é exibido publicamente; no admin aparece mascarado.

## 6.1 Agenda do fornecedor

- Painel em `/fornecedor/agenda` (resumo dos próximos 30 dias também no painel do fornecedor). Cada dia tem uma situação, da mais forte para a mais fraca: **Fechada** (contratação confirmada) → **Reserva** (cliente aceitou a proposta; falta o fornecedor confirmar) → **Bloqueada** (pelo fornecedor) → **Pedido** (solicitação em aberto para a data) → **Livre**.
- Um toque num dia livre ou com pedido bloqueia; num dia bloqueado, libera. Dias fechados não podem ser liberados pela agenda (só pelo fluxo de contratação). Bloqueio de período: até 92 dias por vez, a partir de hoje (fuso do Rio).
- A busca e a IA excluem fornecedores com a data bloqueada ou fechada.

## 7. Avaliações (autenticidade)

1. Só o cliente da contratação pode avaliar, e só se o booking estiver COMPLETED.
2. Uma avaliação por contratação (restrição única no banco).
3. Entra como PENDING; publicada apenas após moderação (rejeitar: ofensas, dados pessoais, conteúdo sem relação com o serviço).
4. Nota média e contagem consideram apenas PUBLISHED e são recalculadas na moderação.
5. Fornecedor pode responder (campo previsto; interface na Fase 2).

## 8. Privacidade nas interações

- O fornecedor vê o primeiro nome do cliente e os dados do evento; telefone e e-mail do cliente só após contratação confirmada.
- O cliente vê telefone/WhatsApp/e-mail do fornecedor só após contratação confirmada.
- A IA não pede nem armazena CPF, endereço completo ou dados bancários.

## 9. Dados de demonstração

- Todo registro fictício tem `is_demo = true` e aparece com o selo "Demonstração"; a faixa amarela no topo avisa o ambiente.
- O seed é bloqueado em `APP_ENV=production`. Antes do lançamento, remover dados demo do banco de produção (nunca semeá-lo).
- Nenhuma tela simula pagamento; o GMV exibido é declarado nas propostas e rotulado como "não processado pela Planfest".

## 10. Limites (anti-abuso)

| Ação | Limite |
|---|---|
| Login | 8 tentativas / 15 min por IP+e-mail |
| Cadastro | 5 / hora por IP |
| Acesso à IA | **Só com conta** (desde 04/12/2026, para controlar o custo da IA): cliente ou fornecedor logado e, quando há envio de e-mail, com o e-mail confirmado. Visitante que digita na home ou abre `/planejar` vê o convite "Criar conta grátis / Já tenho conta"; o texto digitado volta com ele depois do login (`next=/planejar?q=…`) e é enviado à assistente. A API responde 401 `AI_LOGIN` (sem conta) ou 403 `AI_VERIFY` (e-mail sem confirmar). Catálogo e perfis de fornecedor continuam abertos sem cadastro. |
| Mensagens à IA | **3 por conta no total** (somando conversas; **saldo por origem da conversa** (desde 30/11/2026; vale para as conversas de visitante anteriores a 04/12/2026): a conversa iniciada como visitante mantém o saldo de visitante depois do login — não é trocado pelo saldo da conta —, e as conversas iniciadas já logado usam o saldo da conta; o contador desconta no envio e volta se a mensagem falhar; visitante que entra na conta leva o uso junto; mensagem que falha — erro técnico ou nada registrado — não conta (`ai_messages.counts_toward_limit = false`); o saldo aparece na home e no chat antes do envio; sem saldo, a caixa da home fica bloqueada; na última mensagem a IA não faz perguntas nem oferece próximos passos; admin sem limite; ajustável em Administração → Indicadores, 0 desliga). Além disso: 30 / hora por usuário; 90 / hora por IP |
| Solicitações de orçamento | 20 / dia por cliente |

## Distribuição da verba do planejamento (desde 30/11/2026)

- Nenhum serviço recebe verba sugerida abaixo do **mínimo estimado** (`src/lib/budget-allocation.ts`).
- Reserva de 8% para imprevistos, reduzida (até zero) se faltar dinheiro para os mínimos.
- Se o orçamento cobre todos os mínimos: cada serviço recebe o mínimo e a sobra é repartida pela folga (máx − mín) ponderada pela prioridade, sem passar do máximo; o excedente volta para a reserva.
- Se não cobre: os mínimos são garantidos por prioridade (essenciais primeiro) e os serviços que não cabem aparecem como **"fora do orçamento"**, com alerta listando o mínimo de cada um.
- A IA só cita valores em reais que vieram das ferramentas (orçamento, estimativas, verbas, preços de fornecedores) ou do que a pessoa escreveu; frases com outros valores, ou em que a IA "corrige" números anteriores, são removidas pelo servidor (`stripUnbackedAmounts`).

## Lançamento e dados de demonstração (desde 01/12/2026)

- Contas e fornecedores de demonstração (`is_demo`) são removidos por um **administrador real** em Administração → Lançamento ("Remover dados de demonstração", confirmação digitando REMOVER). A remoção é uma transação única, registrada na auditoria, e mantém os dados de pessoas reais.
- Administradores: um admin pode dar ou tirar o papel de administrador de contas reais e ativas de cliente (Usuários e reclamações). Contas demo e de fornecedor não podem virar administradoras.
- A faixa "Ambiente de demonstração" só aparece enquanto houver dados demo e nunca com `APP_ENV=production`. As contas demo só aparecem na tela de login com `APP_ENV=development`.
- Em produção, o seed só roda com `--if-empty` e, num banco vazio, cria apenas categorias e bairros de referência.
- Limites de tentativas (login, cadastro, IA, uploads, pedidos) ficam no banco (`rate_limits`). Login: 8 por IP+e-mail, 15 por conta (de qualquer IP) e 40 por IP, a cada 15 min.
- Suspender/reativar (Usuários): vale para qualquer conta, inclusive administradoras, exceto a própria e as anonimizadas. Reativar um fornecedor (Fornecedores → Reativar conta) também reativa a conta do dono se ela estava suspensa.

## Contas: e-mail, senha e exclusão (desde 01/12/2026)

- **Confirmação de e-mail:** ao criar conta (cliente ou fornecedor) a pessoa recebe um código de 6 números, válido por 15 minutos, com 5 tentativas. Enquanto não confirmar, nenhuma área privada abre (`requireUser` → `/confirmar-email`) e pedidos de orçamento são recusados. Reenvio: 1 por minuto e 6 por hora por conta. Antes de confirmar, a pessoa pode corrigir um e-mail digitado errado.
- A confirmação só é exigida quando o site consegue enviar e-mails (`RESEND_API_KEY` ou `SMTP_URL`). Contas anteriores a 01/12/2026 foram marcadas como confirmadas; contas sem confirmação recebem o código no próximo login.
- **Esqueci minha senha:** a resposta é sempre a mesma, exista ou não a conta. O link vale 30 minutos, funciona uma vez, só chega a contas ativas e reais e invalida os links anteriores. Ao trocar a senha, todas as sessões são encerradas e a pessoa recebe um aviso de "senha alterada". Limites: 3 pedidos/hora por e-mail e 10/hora por IP.
- **Minha conta (`/conta`):** correção de nome e celular, consentimento de novidades (revogável), troca de senha (encerra as outras sessões), exportação dos dados em JSON e exclusão da conta.
- **Exclusão:** pede a senha e a palavra EXCLUIR. Bloqueada se houver reserva ou contratação em andamento (evento futuro ou sem data). Solicitações abertas são canceladas pelas regras normais (a outra parte é avisada). Apaga nome, e-mail, celular, senha, conversas com a IA, notificações, eventos sem solicitação e, para fornecedor, fotos, documento, agenda e contatos do perfil (o perfil sai do catálogo). Mantém, sem identificação, solicitações, propostas, contratações e avaliações. Contas de administrador não se excluem por aqui.

## Privacidade: prazos de guarda (desde 01/12/2026)

| Dado | Prazo |
|---|---|
| Planejamento de visitante sem conta (eventos e conversas) | 90 dias sem uso |
| Sessões | apagadas ao vencer (30 dias) |
| Códigos e links de e-mail | registros apagados em 30 dias |
| IP nos registros de auditoria | removido após 12 meses (Marco Civil exige 6) |
| Negociações de conta excluída | até 5 anos, sem nome nem contato |

Executado por `runRetention()` no máximo uma vez por dia (após uma resposta do site ou pelo `/api/cron/lembretes`). Política completa em `/privacidade`; versão dos termos em `src/lib/legal.ts` (`TERMS_VERSION`).

## Assistente de IA: avaliação das respostas (desde 02/12/2026)

- Abaixo de cada resposta da IA: "Esta resposta ajudou?" (👍 Sim / 👎 Não, com comentário opcional de até 500 caracteres). Só quem conversou avalia (`/api/ai/avaliacao`, mesma origem, 60 avaliações/hora por IP). Pode trocar a avaliação.
- Cada resposta guarda a `PROMPT_VERSION` que a gerou. Administração → Assistente de IA mostra uso e custo de 30 dias, % de respostas que ajudaram por versão do prompt e as respostas que não ajudaram (pergunta, resposta e comentário, sem nome nem contato).
- Ciclo de melhoria: ler as respostas mal avaliadas → ajustar `prompts.ts` → nova `PROMPT_VERSION` → avaliação do `docs/PLANO_DE_TESTES.md` §3 → comparar a % por versão.
- Base legal: legítimo interesse (política de privacidade, versão 2026-12-02).
- Custos (desde 02/12/2026): Administração → Assistente de IA mostra de onde vem a chave (própria da Anthropic, AI Gateway da Netlify ou modo demonstração), o modelo e seus preços, gasto e projeção do mês, custo médio por conversa, custo por dia (14 dias) e por modelo (30 dias). Valores são estimativas pelos tokens; o cobrado de fato está no painel da Anthropic. `USD_BRL_RATE` (opcional) mostra a ordem de grandeza em reais.

## Página do evento, convites e presentes (desde 19/12/2026; revisada em 20 e 28/12/2026)

- **Quem usa:** cliente (anfitrião) com conta, em `/painel/paginas`. Até 20 páginas por conta; pode partir de uma festa já planejada (data, local e modelo vêm junto).
- **Modelos por tipo de festa** (`src/lib/site-templates.ts`): casamento (serifa Cormorant, nomes em Great Vibes, abertura em foto cheia, ornamentos finos), 15 anos (Playfair, brilhos), festa infantil (Fredoka, confetes, foto em moldura orgânica, ondinha), chá de bebê/revelação (pastel, nuvens), aniversário (Bricolage, abertura dividida com o dia em destaque), corporativo (sóbrio) e clássico. Cada modelo tem 3–5 paletas e textos próprios (ex.: "Vamos nos casar", "Vem brincar com a gente?"). O modelo é sugerido pelo tipo da festa planejada e pode ser trocado a qualquer momento. Fontes servidas pelo próprio site (@fontsource), só nas rotas da página.
- **Conteúdo:** nome, anfitriões/homenageados (em letra cursiva no casamento e 15 anos), história, data, horário, local ("Ver no mapa", "Como chegar"), traje, prazo de confirmação, **programação** (uma linha por item, "16:00 Cerimônia"), contagem regressiva, "Adicionar à agenda", até **12 fotos** (a primeira é a capa). **Sem vídeos** (removidos em 28/12/2026 a pedido do fundador). **Fotos sempre à vista para o anfitrião:** a área "Adicionar fotos" (tocar ou arrastar) fica no topo da aba Página e no Painel, e a prévia avisa quando a página ainda não tem fotos. Estados: **rascunho** → **publicada** (exige data e local; com presentes cadastrados e ativos, exige a chave Pix).
- **Link único da festa** (`/convite/{inviteToken}`, 32 caracteres): o anfitrião envia o mesmo link para todos (WhatsApp, grupo, e-mail, QR Code para imprimir). Quem abre informa **nome, se vai, acompanhantes (até o limite da página, 0–10, padrão 4), nomes dos acompanhantes e mensagem**. Respostas "vou" ficam **aguardando aprovação do anfitrião** (`event_guests.approval = PENDING`); o anfitrião aprova (podendo reduzir os acompanhantes) ou não aprova. Respostas "não vou" não precisam de aprovação. O anfitrião recebe uma notificação a cada resposta. Quem responde ganha um **link pessoal** (`/convite/{token}`) e um cookie `pf_g_{site}` (180 dias) para voltar reconhecido; se pedir mais acompanhantes do que o aprovado, volta para aprovação. O link da festa pode ser trocado (o antigo para de funcionar; respostas ficam). Campo-isca contra robôs; 20 respostas por hora por IP; 500 respostas por página.
- **Convites individuais (opcional):** o anfitrião ainda pode cadastrar pessoas (`Nome; acompanhantes; grupo`); cada uma recebe um link pessoal e **já entra aprovada**.
- **Painel:** pessoas confirmadas (aprovadas, convidado + acompanhantes), aguardando aprovação, não vão, não aprovados, mensagens, presentes. A página do convite não é indexada e não envia o endereço com o token a outros sites (`Referrer-Policy: no-referrer`).
- **Presentes em dinheiro = Pix do anfitrião + comprovante.** O convidado escolhe um presente (valor sugerido) ou "valor livre", paga com o QR/"Pix copia e cola" gerado com a chave do anfitrião (BR Code estático, `src/lib/pix.ts`) e **anexa o comprovante** (JPG, PNG, WebP ou PDF até 5 MB; imagens reduzidas no aparelho) — obrigatório. O presente entra como **"com comprovante"** (`DECLARED`) e **conta no total recebido**; o anfitrião vê o comprovante no painel (`/api/paginas/comprovante/{id}`, só o dono) e pode marcar **Conferido** (`CONFIRMED`) ou **Não recebi** (`CANCELLED`, sai do total). Comprovantes podem ser editados por quem envia: o painel lembra de conferir valores altos no banco. **A Planfest não recebe, não guarda, não repassa e não cobra taxa** sobre esses valores e não grava nada em `transactions` (princípio 4). Só o anfitrião vê quem presenteou, o valor e o comprovante.
- **Taxa sobre contribuições:** escolhida pelo fundador em 19/12/2026 como modelo de cobrança, **só é possível quando o dinheiro passar pela Planfest** (pagamento integrado com intermediário, Fase 4). Até lá, os presentes são gratuitos para o anfitrião. Ver `MODELO_DE_NEGOCIOS.md` §4.
- **Limites:** 60 presentes na lista; presente de R$ 1 a R$ 50.000; 20 presentes por convidado e 2.000 por página; 20 envios de presente por hora por IP; 200 alterações por hora por anfitrião.
- **Privacidade:** fotos servidas por `/api/paginas/midia/{id}` só ao anfitrião ou a quem tem o link da festa ou um link pessoal de página publicada. Página, respostas, fotos, presentes e comprovantes são apagados ao apagar a página ou excluir a conta e, de qualquer forma, **12 meses após a data da festa** (`runRetention`, `EVENT_SITE_RETENTION_DAYS`).
