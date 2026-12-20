import type { Metadata } from "next";
import Link from "next/link";
import { Filled, LegalDoc, type LegalSection } from "@/components/legal-doc";
import { legalInfo, TERMS_VERSION, type LegalInfo } from "@/lib/legal";
import { getT } from "@/server/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Política de privacidade", "Privacy policy") };
}

const DATE_PT = "2 de dezembro de 2026";
const DATE_EN = "December 2, 2026";

export default async function Privacidade() {
  const { lang } = await getT();
  const l = legalInfo();
  return lang === "en" ? <English l={l} /> : <Portugues l={l} />;
}

function Contact({ l, en = false }: { l: LegalInfo; en?: boolean }) {
  const tbd = en ? "[to be defined]" : "[a definir]";
  return (
    <ul>
      <li>{en ? "Controller" : "Controlador"}: <Filled value={l.name} placeholder={tbd} />{l.document && <> — {en ? "CNPJ" : "CNPJ/CPF"} {l.document}</>}</li>
      <li>{en ? "Address" : "Endereço"}: <Filled value={l.address} placeholder={tbd} /></li>
      <li>{en ? "Data protection officer (DPO)" : "Encarregado pelo tratamento de dados (DPO)"}: <Filled value={l.dpoName} placeholder={tbd} /></li>
      <li>
        {en ? "DPO channel" : "Canal do encarregado"}:{" "}
        {l.privacyEmail ? <a className="font-semibold text-pitanga" href={`mailto:${l.privacyEmail}`}>{l.privacyEmail}</a> : <Filled value={null} placeholder={tbd} />}
      </li>
    </ul>
  );
}

function Portugues({ l }: { l: LegalInfo }) {
  const sections: LegalSection[] = [
    {
      id: "quem-somos",
      title: "Quem trata seus dados",
      body: (
        <>
          <p>A Planfest é uma plataforma que ajuda a planejar festas com uma assistente de inteligência artificial e conecta quem organiza a festa a fornecedores independentes. Para os dados descritos aqui, a Planfest é a <strong>controladora</strong> (art. 5º, VI, da Lei nº 13.709/2018 — LGPD).</p>
          <Contact l={l} />
          <p>Os fornecedores que recebem sua solicitação passam a ser controladores independentes dos dados que você envia a eles e respondem pelo uso que fizerem.</p>
        </>
      ),
    },
    {
      id: "dados",
      title: "Quais dados coletamos",
      body: (
        <ul>
          <li><strong>Conta:</strong> nome, e-mail, celular (opcional), senha (guardada só como hash, nunca em texto), data de aceite dos termos, data de confirmação do e-mail e sua escolha sobre receber novidades.</li>
          <li><strong>Planejamento:</strong> o que você informa sobre a festa (tipo, data, bairro, número de convidados, orçamento, preferências) e as mensagens trocadas com a assistente de IA. Conversar com a assistente exige uma conta; planejamentos de visitante feitos antes de 04/12/2026 ficam ligados a um identificador aleatório num cookie até serem levados para uma conta ou apagados no prazo abaixo.</li>
          <li><strong>Negociação:</strong> solicitações de orçamento, mensagens com fornecedores, propostas, reservas, contratações, avaliações e reclamações.</li>
          <li><strong>Fornecedores:</strong> nome fantasia, razão social, CPF ou CNPJ (nunca exibido publicamente), nome do responsável, e-mail e telefone comerciais, endereço da base com CEP (rua, número e CEP visíveis só ao próprio fornecedor e à administração; no catálogo aparecem bairro e município), cidades atendidas, descrição, faixa de preços, categorias, agenda, fotos, o documento enviado para verificação (visível só ao próprio fornecedor e à administração) e as mensagens trocadas com a equipe Planfest sobre o cadastro.</li>
          <li><strong>Página do evento e convidados:</strong> quando você cria a página da sua festa, guardamos o que você escreve nela (título, anfitriões, história, data, local, fotos), a sua chave Pix e o nome/cidade do titular (mostrados aos convidados para o pagamento), os links de vídeos que você incorporar (YouTube, Vimeo ou Google Drive) e o que cada convidado responde pelo link do convite: nome, presença, nomes dos acompanhantes e mensagem, além dos presentes que ele enviar (nome, valor, recado e o <strong>comprovante do Pix</strong> anexado — que pode conter nome, banco e parte do CPF de quem pagou). Convites individuais que você cadastrar guardam nome, grupo e número de acompanhantes. A Planfest não recebe nem guarda dados bancários de pagamento: o Pix é feito no app do banco de cada um.</li>
          <li><strong>Uso e segurança:</strong> endereço IP, navegador, data e hora de acesso, ações relevantes na conta (registros de acesso e de auditoria) e contadores de tentativas para bloquear abusos.</li>
        </ul>
      ),
    },
    {
      id: "finalidades",
      title: "Para que usamos e com qual base legal",
      body: (
        <table className="w-full text-sm">
          <thead><tr><th>Finalidade</th><th>Base legal (LGPD)</th></tr></thead>
          <tbody>
            <tr><td>Criar e manter sua conta, montar o planejamento, buscar fornecedores, enviar solicitações e acompanhar propostas e contratações.</td><td>Execução de contrato e procedimentos preliminares (art. 7º, V).</td></tr>
            <tr><td>Confirmar que o e-mail é seu, recuperar a senha, avisar sobre a sua conta e as suas solicitações.</td><td>Execução de contrato (art. 7º, V).</td></tr>
            <tr><td>Segurança da plataforma: limites de tentativas, prevenção a fraudes, verificação de documento e contato de fornecedores, moderação de avaliações.</td><td>Legítimo interesse (art. 7º, IX), sempre limitado ao necessário.</td></tr>
            <tr><td>Guardar registros de acesso (IP, data e hora).</td><td>Obrigação legal — Marco Civil da Internet, art. 15 (art. 7º, II).</td></tr>
            <tr><td>Guardar o histórico de negociações depois que uma conta é excluída.</td><td>Exercício regular de direitos em processo (art. 7º, VI) e art. 16 da LGPD.</td></tr>
            <tr><td>Página do evento: mostrar a página aos convidados pelo link pessoal, registrar confirmações, mensagens e presentes informados e exibir tudo no painel do anfitrião.</td><td>Execução de contrato com o anfitrião (art. 7º, V). Para os convidados, legítimo interesse do anfitrião e da Planfest em organizar o evento para o qual foram convidados (art. 7º, IX); o convidado só informa o que quiser. O comprovante do Pix serve só para o anfitrião identificar o presente.</td></tr>
            <tr><td>Conversar com fornecedores sobre o cadastro (dados que faltam, documentos, avisos) e conferir o endereço e as cidades atendidas.</td><td>Execução de contrato (art. 7º, V) e legítimo interesse na segurança do catálogo (art. 7º, IX).</td></tr>
            <tr><td>Melhorar a assistente de IA a partir das avaliações “ajudou / não ajudou” das respostas.</td><td>Legítimo interesse (art. 7º, IX). A equipe lê só a pergunta, a resposta e o comentário avaliados, sem nome nem contato.</td></tr>
            <tr><td>Enviar dicas e novidades por e-mail.</td><td>Consentimento (art. 7º, I), que você pode retirar a qualquer momento em Minha conta.</td></tr>
          </tbody>
        </table>
      ),
    },
    {
      id: "ia",
      title: "Assistente de inteligência artificial",
      body: (
        <>
          <p>As mensagens do planejamento são enviadas à Anthropic, PBC (Estados Unidos), contratada como operadora para gerar as respostas. Pelos termos comerciais da Anthropic, os dados enviados pela API não são usados para treinar modelos e são apagados em até 30 dias, salvo exceções previstas nesses termos (como a apuração de uso indevido).</p>
          <p>Os valores do planejamento são calculados pelo nosso servidor e sempre aparecem como <strong>estimativa</strong>. A IA só recomenda fornecedores cadastrados na plataforma. Recomendações e ordenação de fornecedores são automatizadas: você pode pedir a revisão delas por uma pessoa (art. 20 da LGPD) pelo canal do encarregado.</p>
          <p>Abaixo de cada resposta você pode dizer se ela ajudou. Respostas marcadas como “não ajudou” (e o comentário, se você escrever um) são lidas pela equipe para melhorar a assistente, sem seu nome ou contato. Avaliar é opcional.</p>
          <p>Não escreva na conversa CPF, endereço completo, dados bancários, informações de saúde ou o nome completo de crianças: nada disso é necessário para planejar a festa.</p>
        </>
      ),
    },
    {
      id: "compartilhamento",
      title: "Com quem compartilhamos",
      body: (
        <ul>
          <li><strong>Fornecedores que você escolher:</strong> recebem a descrição do evento (tipo, data, bairro, convidados, verba), seu primeiro nome e as mensagens da solicitação. Nome completo, e-mail e celular só são mostrados ao fornecedor depois que ele confirma a contratação.</li>
          <li><strong>Convidados de uma página de evento:</strong> quem tem o link do convite vê o conteúdo publicado pelo anfitrião, inclusive a chave Pix e o nome do titular. As respostas, os presentes e os comprovantes de cada convidado só aparecem para o anfitrião, nunca para os outros convidados.</li>
          <li><strong>YouTube, Vimeo e Google Drive:</strong> quando o anfitrião incorpora um vídeo, o player é carregado desses serviços (o YouTube no modo sem cookies de rastreio), que recebem o endereço IP de quem assiste, conforme as políticas deles.</li>
          <li><strong>Consulta de CEP:</strong> o CEP digitado pelo fornecedor é consultado no ViaCEP ou na BrasilAPI só para preencher rua, bairro e município.</li>
          <li><strong>Clientes:</strong> veem o perfil público do fornecedor (nome fantasia, descrição, fotos, região, preços, avaliações). CPF, CNPJ e documentos nunca são públicos.</li>
          <li><strong>Operadores que mantêm o serviço:</strong> Netlify (hospedagem do site, EUA), Neon (banco de dados), Anthropic (assistente de IA, EUA), o provedor de envio de e-mails e o OpenStreetMap/Nominatim (recebe só o bairro e o município do fornecedor para localizar o ponto no mapa).</li>
          <li><strong>Autoridades:</strong> quando houver obrigação legal ou ordem judicial.</li>
        </ul>
      ),
    },
    {
      id: "transferencia",
      title: "Transferência internacional",
      body: (
        <p>Parte dos operadores fica fora do Brasil, principalmente nos Estados Unidos. Essas transferências seguem o art. 33 da LGPD e a Resolução CD/ANPD nº 19/2024, com cláusulas contratuais de proteção de dados firmadas com os operadores e, quando aplicável, por serem necessárias à execução do contrato com você (art. 33, IX). Você pode pedir cópia das cláusulas pelo canal do encarregado.</p>
      ),
    },
    {
      id: "prazos",
      title: "Por quanto tempo guardamos",
      body: (
        <table className="w-full text-sm">
          <thead><tr><th>Dado</th><th>Prazo</th></tr></thead>
          <tbody>
            <tr><td>Dados da conta</td><td>Enquanto a conta existir. Ao excluir a conta, nome, e-mail, celular, senha, conversas com a IA e notificações são apagados na hora.</td></tr>
            <tr><td>Solicitações, propostas e contratações de uma conta excluída</td><td>Até 5 anos, sem nome nem contato, para defesa em eventuais disputas (prazos do Código de Defesa do Consumidor e do Código Civil).</td></tr>
            <tr><td>Registros de acesso (IP, data e hora)</td><td>12 meses (o Marco Civil exige no mínimo 6); depois o IP é apagado.</td></tr>
            <tr><td>Planejamento de visitante que não criou conta</td><td>90 dias sem uso.</td></tr>
            <tr><td>Página do evento, convidados, respostas, fotos, presentes e comprovantes do Pix</td><td>Até o anfitrião apagar a página ou excluir a conta; de qualquer forma, apagados 12 meses após a data da festa (ou 12 meses sem alteração, se a página não tiver data).</td></tr>
            <tr><td>Mensagens entre a equipe e o fornecedor</td><td>Enquanto a conta do fornecedor existir; apagadas ao excluir a conta.</td></tr>
            <tr><td>Códigos e links enviados por e-mail</td><td>Valem 15 a 30 minutos; os registros são apagados em 30 dias.</td></tr>
            <tr><td>Sessão de login</td><td>Até 30 dias ou até você sair.</td></tr>
            <tr><td>Cópias de segurança do banco</td><td>Pelo prazo de restauração do provedor (até 30 dias).</td></tr>
          </tbody>
        </table>
      ),
    },
    {
      id: "direitos",
      title: "Seus direitos e como exercê-los",
      body: (
        <>
          <p>Pela LGPD (art. 18) você pode pedir: confirmação de que tratamos seus dados; acesso; correção; anonimização, bloqueio ou eliminação de dados desnecessários; portabilidade; eliminação dos dados tratados com consentimento; informação sobre com quem compartilhamos; informação sobre a possibilidade de não consentir; revogação do consentimento; oposição a tratamento irregular; e revisão de decisões automatizadas (art. 20).</p>
          <ul>
            <li>Em <Link href="/conta" className="font-semibold text-pitanga">Minha conta</Link> você corrige seus dados, retira o consentimento de novidades, baixa todos os seus dados (JSON) e exclui a conta.</li>
            <li>Para os demais pedidos, escreva ao canal do encarregado. Podemos pedir uma confirmação para ter certeza de que o pedido é seu. Respondemos em até 15 dias.</li>
            <li>Você também pode peticionar à Autoridade Nacional de Proteção de Dados (ANPD).</li>
          </ul>
        </>
      ),
    },
    {
      id: "cookies",
      title: "Cookies e armazenamento no navegador",
      body: (
        <>
          <p>Usamos só o necessário para o site funcionar. Não usamos cookies de publicidade nem de análise de terceiros.</p>
          <ul>
            <li><code>pf_session</code> — mantém você conectado (até 30 dias; inacessível a scripts).</li>
            <li><code>pf_anon</code> — liga a uma conta o planejamento feito como visitante antes de 04/12/2026 (30 dias).</li>
          <li><code>pf_g_…</code> — lembra, no aparelho do convidado, a resposta dada pelo link de um convite, para ele poder mudá-la e enviar presentes sem digitar o nome de novo (180 dias).</li>
            <li><code>pf_lang</code> — idioma escolhido.</li>
            <li>Armazenamento local do navegador — lembra os fornecedores que você marcou no planejamento, só no seu aparelho.</li>
          </ul>
        </>
      ),
    },
    {
      id: "seguranca",
      title: "Segurança e incidentes",
      body: (
        <p>Usamos conexão criptografada (HTTPS), senhas com hash bcrypt, códigos e tokens guardados só como hash, controle de acesso por perfil, limites de tentativas e registros de auditoria. Documentos de fornecedores ficam visíveis apenas ao próprio fornecedor e à administração. Se um incidente puder causar risco ou dano relevante, comunicaremos a ANPD e as pessoas afetadas nos prazos da Resolução CD/ANPD nº 15/2024.</p>
      ),
    },
    {
      id: "criancas",
      title: "Crianças e adolescentes",
      body: (
        <p>A Planfest é destinada a maiores de 18 anos; não é permitido criar conta antes disso. No planejamento de festas infantis, basta informar a idade da criança — não informe nome completo, foto ou escola. Qualquer dado de criança é tratado no seu melhor interesse (art. 14 da LGPD). Se perceber uma conta de menor de idade, avise pelo canal do encarregado para a removermos.</p>
      ),
    },
    {
      id: "mudancas",
      title: "Mudanças nesta política",
      body: (
        <p>Quando mudarmos algo relevante, avisaremos no site e, se você tiver conta, por e-mail, antes de a mudança valer. Versão em vigor: {TERMS_VERSION}.</p>
      ),
    },
  ];
  return (
    <LegalDoc
      title="Política de privacidade"
      updated={`Em vigor desde ${DATE_PT}.`}
      intro={<p>Esta política explica, em linguagem direta, quais dados pessoais a Planfest trata, por que, com quem compartilha, por quanto tempo guarda e como você exerce seus direitos. Ela vale para o site e para todas as contas — clientes e fornecedores.</p>}
      sections={sections}
    />
  );
}

function English({ l }: { l: LegalInfo }) {
  const sections: LegalSection[] = [
    {
      id: "who",
      title: "Who processes your data",
      body: (
        <>
          <p>Planfest helps people plan parties with an AI assistant and connects them with independent vendors. For the data described here, Planfest is the <strong>controller</strong> under Brazil’s General Data Protection Law (LGPD, Law 13,709/2018).</p>
          <Contact l={l} en />
          <p>Vendors who receive your request become independent controllers of the data you send them.</p>
        </>
      ),
    },
    {
      id: "data",
      title: "What we collect",
      body: (
        <ul>
          <li><strong>Account:</strong> name, email, mobile (optional), password (stored only as a hash), date you accepted the terms, email confirmation date and your choice about receiving news.</li>
          <li><strong>Planning:</strong> what you tell us about the party (type, date, neighborhood, guests, budget, preferences) and your messages with the AI assistant. Chatting with the assistant requires an account; visitor plans made before Dec 4, 2026 are linked to a random identifier in a cookie until moved to an account or deleted within the period below.</li>
          <li><strong>Negotiation:</strong> quote requests, messages with vendors, proposals, reservations, bookings, reviews and complaints.</li>
          <li><strong>Vendors:</strong> trade and legal name, CPF or CNPJ (never public), responsible person, business email and phone, neighborhood and municipality, service radius, description, prices, categories, calendar, photos and the ID document uploaded for verification (visible only to the vendor and administrators).</li>
          <li><strong>Usage and security:</strong> IP address, browser, access date and time, relevant account actions (access and audit logs) and attempt counters to block abuse.</li>
        </ul>
      ),
    },
    {
      id: "purposes",
      title: "Why we use it and the legal basis",
      body: (
        <ul>
          <li>Account, planning, vendor search, requests, proposals and bookings — performance of a contract (art. 7, V).</li>
          <li>Email confirmation, password recovery and account notices — performance of a contract (art. 7, V).</li>
          <li>Platform security, fraud prevention, vendor verification and review moderation — legitimate interest (art. 7, IX).</li>
          <li>Access logs (IP, date and time) — legal obligation under Brazil’s Internet Civil Framework, art. 15 (art. 7, II).</li>
          <li>Improving the AI assistant from “helpful / not helpful” ratings — legitimate interest (art. 7, IX); the team reads only the rated question, answer and comment, without name or contact.</li>
          <li>Keeping negotiation history after an account is deleted — exercise of rights in legal proceedings (art. 7, VI; art. 16).</li>
          <li>Tips and news by email — consent (art. 7, I), which you can withdraw at any time in My account.</li>
        </ul>
      ),
    },
    {
      id: "ai",
      title: "AI assistant",
      body: (
        <>
          <p>Planning messages are sent to Anthropic, PBC (United States), hired as a processor to generate replies. Under Anthropic’s commercial terms, API data is not used to train models and is deleted within 30 days, except as those terms provide (such as investigating misuse).</p>
          <p>Plan amounts are calculated by our server and always shown as <strong>estimates</strong>. The AI only recommends vendors registered on the platform. Recommendations and vendor ranking are automated; you can ask for human review (LGPD art. 20) through the DPO channel.</p>
          <p>Below each answer you can say whether it helped. Answers marked “not helpful” (and your comment, if any) are read by the team to improve the assistant, without your name or contact. Rating is optional.</p>
          <p>Don’t type your CPF, full address, bank details, health information or a child’s full name in the chat.</p>
        </>
      ),
    },
    {
      id: "sharing",
      title: "Who we share it with",
      body: (
        <ul>
          <li><strong>Vendors you choose:</strong> receive the event description (type, date, neighborhood, guests, budget), your first name and request messages. Your full name, email and phone are shown only after the vendor confirms the booking.</li>
          <li><strong>Customers:</strong> see the vendor’s public profile. CPF, CNPJ and documents are never public.</li>
          <li><strong>Processors:</strong> Netlify (hosting, US), Neon (database), Anthropic (AI, US), the email provider and OpenStreetMap/Nominatim (receives only the vendor’s neighborhood and municipality).</li>
          <li><strong>Authorities:</strong> when required by law or court order.</li>
        </ul>
      ),
    },
    {
      id: "transfer",
      title: "International transfer",
      body: <p>Some processors are outside Brazil, mainly in the United States. These transfers follow LGPD art. 33 and ANPD Resolution 19/2024, with data protection clauses signed with the processors and, where applicable, because they are needed to perform the contract with you (art. 33, IX). You can request a copy of the clauses through the DPO channel.</p>,
    },
    {
      id: "retention",
      title: "How long we keep it",
      body: (
        <ul>
          <li>Account data: while the account exists. Deleting the account erases name, email, phone, password, AI conversations and notifications immediately.</li>
          <li>Requests, proposals and bookings of a deleted account: up to 5 years, without name or contact, for defense in disputes.</li>
          <li>Access logs (IP, date and time): 12 months (the law requires at least 6); then the IP is erased.</li>
          <li>Plans of visitors who never created an account: 90 days without use.</li>
          <li>Email codes and links: valid for 15 to 30 minutes; records erased after 30 days.</li>
          <li>Login session: up to 30 days or until you sign out.</li>
          <li>Database backups: the provider’s restore window (up to 30 days).</li>
        </ul>
      ),
    },
    {
      id: "rights",
      title: "Your rights",
      body: (
        <>
          <p>Under LGPD art. 18 you may request confirmation, access, correction, anonymization or deletion, portability, information about sharing, withdrawal of consent, objection and review of automated decisions (art. 20).</p>
          <ul>
            <li>In <Link href="/conta" className="font-semibold text-pitanga">My account</Link> you can correct your data, withdraw consent for news, download all your data (JSON) and delete your account.</li>
            <li>For other requests, write to the DPO channel. We may ask for confirmation that the request is yours. We reply within 15 days.</li>
            <li>You may also petition Brazil’s data protection authority (ANPD).</li>
          </ul>
        </>
      ),
    },
    {
      id: "cookies",
      title: "Cookies and browser storage",
      body: (
        <ul>
          <li><code>pf_session</code> — keeps you signed in (up to 30 days; not accessible to scripts).</li>
          <li><code>pf_anon</code> — links a plan made as a visitor before Dec 4, 2026 to an account (30 days).</li>
          <li><code>pf_lang</code> — chosen language.</li>
          <li>Local browser storage — remembers the vendors you selected while planning, only on your device.</li>
          <li>No third-party advertising or analytics cookies.</li>
        </ul>
      ),
    },
    {
      id: "security",
      title: "Security and incidents",
      body: <p>HTTPS, bcrypt password hashes, codes and tokens stored only as hashes, role-based access, attempt limits and audit logs. If an incident may cause relevant risk or harm, we will notify the ANPD and affected people within the deadlines of ANPD Resolution 15/2024.</p>,
    },
    {
      id: "children",
      title: "Children and teenagers",
      body: <p>Planfest is for people aged 18 or over. For children’s parties, the child’s age is enough — don’t share a full name, photo or school. Any child data is processed in the child’s best interest (LGPD art. 14).</p>,
    },
    {
      id: "changes",
      title: "Changes",
      body: <p>We will announce relevant changes on the site and, if you have an account, by email before they take effect. Current version: {TERMS_VERSION}.</p>,
    },
  ];
  return (
    <LegalDoc
      title="Privacy policy"
      updated={`Effective ${DATE_EN}.`}
      note="Translation for convenience. The Portuguese version prevails."
      intro={<p>This policy explains which personal data Planfest processes, why, who we share it with, how long we keep it and how to exercise your rights.</p>}
      sections={sections}
    />
  );
}
