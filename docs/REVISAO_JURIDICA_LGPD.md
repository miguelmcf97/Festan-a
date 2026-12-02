# Revisão jurídica — LGPD e direito digital (01/12/2026)

> **Ressalva.** Esta revisão foi feita com base na LGPD (Lei 13.709/2018), no Marco Civil da Internet (Lei 12.965/2014), no Código de Defesa do Consumidor, no Decreto 7.962/2013 (comércio eletrônico), no ECA Digital (Lei 15.211/2025) e nas resoluções da ANPD citadas. Ela organiza o trabalho e corrige o produto, mas **não substitui o parecer de um advogado inscrito na OAB**, que deve validar os textos finais antes da divulgação ampla. Normas citadas conferidas em 01/12/2026.

## 1. Diagnóstico (antes desta revisão)

| # | Achado | Risco | Situação |
|---|---|---|---|
| 1 | Termos e política marcados como "minuta"; encarregado "a definir"; controlador sem identificação (art. 9º, II/III; art. 41) | Alto | **Corrigido** — textos novos; identificação por variáveis `LEGAL_*` (pendência do fundador, item 3.1) |
| 2 | Aceite no cadastro tratado como "consentimento" para tudo | Médio | **Corrigido** — conta e planejamento usam execução de contrato (art. 7º, V); consentimento só para novidades por e-mail (revogável); versão dos termos registrada |
| 3 | Direitos do titular (art. 18) só por e-mail "a definir" | Alto | **Corrigido** — Minha conta: correção, revogação, exportação JSON, exclusão com anonimização |
| 4 | Sem prazos de guarda; dados de visitantes guardados indefinidamente | Médio | **Corrigido** — tabela na política e rotina automática (`runRetention`) |
| 5 | Envio de conversas à Anthropic (EUA) sem informar transferência internacional | Alto | **Corrigido no texto** — seção própria (art. 33; Res. CD/ANPD 19/2024). Contratos: item 3.3 |
| 6 | Sem restrição de idade | Médio | **Corrigido** — 18+ nos termos e no aceite; orientação para festas infantis (art. 14) |
| 7 | Cookies não descritos | Baixo | **Corrigido** — só cookies necessários, listados na política (sem banner: não há cookies de terceiros) |
| 8 | Sem confirmação de e-mail nem recuperação de senha | Médio (segurança) | **Corrigido** — código de 6 dígitos e link de uso único |
| 9 | Sem compromisso de comunicação de incidentes | Médio | **Corrigido no texto** — Res. CD/ANPD 15/2024 (3 dias úteis). Plano interno: item 3.6 |
| 10 | Fornecedor recebe dados do cliente sem regra de uso | Médio | **Corrigido** — cláusula nos termos: uso só para a solicitação/serviço |
| 11 | CPF/CNPJ e documentos | — | Já adequado: nunca públicos; documento visível só ao dono e à administração |
| 12 | Contato do cliente | — | Já adequado: fornecedor vê só o primeiro nome até a contratação confirmada |

## 2. O que mudou no produto

- `/privacidade` e `/termos` reescritos (PT prevalece; EN de conveniência), com sumário, bases legais por finalidade, operadores, transferência internacional, prazos, direitos, cookies, segurança, crianças, foro do consumidor (CDC art. 101, I) e limitação de responsabilidade sem afastar o CDC (art. 51, I).
- Aceite: "Tenho 18 anos ou mais, li e aceito os termos de uso e estou ciente da política de privacidade"; versão (`TERMS_VERSION`) gravada na auditoria.
- `/conta` (Minha conta) e `/api/conta/exportar`; exclusão bloqueada só quando há reserva/contratação em andamento.
- Rodapé com razão social, CNPJ, endereço e contato quando configurados (Decreto 7.962/2013, art. 2º).
- Prazos: visitantes 90 dias; IP de auditoria 12 meses (Marco Civil, art. 15, exige no mínimo 6); negociações de conta excluída até 5 anos sem identificação.
- Administração → Lançamento mostra as pendências jurídicas e de e-mail.

## 3. Pendências do fundador (antes de divulgar)

1. **Identificação do controlador.** Preencher na Netlify: `LEGAL_NAME`, `LEGAL_DOCUMENT` (CNPJ), `LEGAL_ADDRESS`, `PRIVACY_EMAIL`, `DPO_NAME`. Operar como pessoa jurídica é recomendado (o Marco Civil fala em provedor "constituído na forma de pessoa jurídica" e isso separa o patrimônio pessoal).
2. **Encarregado (DPO).** Agente de pequeno porte pode ser dispensado de indicar encarregado (Res. CD/ANPD 2/2022), mas precisa de canal de comunicação; como a plataforma usa IA, recomendo indicar o próprio fundador e um e-mail dedicado (Res. CD/ANPD 18/2024).
3. **Contratos com operadores.** Aceitar/arquivar os DPAs da Anthropic, Netlify, Neon e do provedor de e-mail e conferir se incorporam as cláusulas-padrão da ANPD (Res. 19/2024; prazo de adequação encerrado em 23/08/2025) ou se a transferência se apoia no art. 33, IX. **Ponto para o advogado.**
4. **Registro das operações (art. 37).** Versão inicial na seção 4 abaixo — manter atualizada.
5. **Relatório de impacto (RIPD).** Recomendado pelo uso de IA e de recomendação automatizada; pode ser exigido pela ANPD (art. 38).
6. **Plano de incidentes.** Quem decide, como avaliar risco, modelo de comunicação; prazo de 3 dias úteis (o dobro para agente de pequeno porte); guardar o registro do incidente por 5 anos.
7. **ECA Digital (em vigor desde 17/03/2026).** A lei afasta a autodeclaração de idade em serviços com acesso provável por menores ou conteúdo impróprio. O Planfest é voltado a adultos, mas há categorias como bebidas/bar. **Ponto para o advogado:** confirmar se a autodeclaração 18+ basta ou se é preciso outro mecanismo para essas categorias.
8. **Documento do fornecedor.** Minimização: avaliar aceitar só cartão CNPJ/MEI e apagar o documento X dias após a verificação (hoje fica até a exclusão da conta).
9. **E-mail próprio.** Domínio com SPF/DKIM no provedor de e-mail (também melhora a entrega do código).
10. **Marketing.** Quando houver e-mails de novidades: só para quem marcou a opção e com link de descadastro em cada envio.

## 4. Registro das operações de tratamento (versão inicial)

| Operação | Dados | Titulares | Base legal | Operadores / destino | Prazo |
|---|---|---|---|---|---|
| Conta | nome, e-mail, celular, hash de senha, aceite, confirmação do e-mail | clientes, fornecedores | art. 7º, V | Neon, Netlify | enquanto ativa |
| Planejamento com IA | evento, preferências, mensagens | clientes e visitantes | art. 7º, V | Anthropic (EUA, até 30 dias), Neon | 90 dias (visitante) / conta |
| Solicitações e contratações | evento, mensagens, propostas, reservas | clientes, fornecedores | art. 7º, V; VI após exclusão | Neon | até 5 anos sem identificação |
| Perfil de fornecedor | CPF/CNPJ, responsável, contatos, fotos, documento, agenda | fornecedores | art. 7º, V; IX (verificação) | Neon, OpenStreetMap (bairro/município) | enquanto ativa |
| Segurança | IP, navegador, ações, tentativas | todos | art. 7º, II (Marco Civil) e IX | Neon | IP por 12 meses |
| E-mails transacionais | e-mail, nome, código/link | contas | art. 7º, V | provedor de e-mail | 30 dias (registros) |
| Novidades | e-mail | quem consentiu | art. 7º, I | provedor de e-mail | até revogar |
