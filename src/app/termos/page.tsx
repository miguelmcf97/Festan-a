import type { Metadata } from "next";
import Link from "next/link";
import { Filled, LegalDoc, type LegalSection } from "@/components/legal-doc";
import { legalInfo, TERMS_VERSION } from "@/lib/legal";
import { BOOKING_CONFIRM_HOURS } from "@/lib/quote-rules";
import { getT } from "@/server/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Termos de uso", "Terms of use") };
}

export default async function Termos() {
  const { lang } = await getT();
  const l = legalInfo();
  const pt = lang !== "en";
  const tbd = pt ? "[a definir]" : "[to be defined]";
  const who = (
    <p>
      {pt ? "A plataforma Planfest é operada por" : "The Planfest platform is operated by"} <Filled value={l.name} placeholder={tbd} />
      {l.document && <>, {pt ? "inscrita no CNPJ/CPF" : "registration no."} {l.document}</>}
      {l.address && <>, {pt ? "com endereço em" : "address"} {l.address}</>}. {pt ? "Contato:" : "Contact:"}{" "}
      {l.supportEmail ? <a className="font-semibold text-pitanga" href={`mailto:${l.supportEmail}`}>{l.supportEmail}</a> : <Filled value={null} placeholder={tbd} />}.
    </p>
  );

  const ptSections: LegalSection[] = [
    { id: "quem", title: "Quem somos e o que estes termos regulam", body: <>{who}<p>Estes termos valem para todo uso do site, por clientes (quem organiza a festa) e fornecedores (quem presta serviços para festas). Ao criar uma conta você declara que leu e aceita estes termos e que está ciente da <Link href="/privacidade" className="font-semibold text-pitanga">política de privacidade</Link>.</p></> },
    { id: "conta", title: "Conta", body: (
      <ul>
        <li>É preciso ter 18 anos ou mais e plena capacidade civil.</li>
        <li>Os dados informados devem ser verdadeiros e atualizados. Você confirma o e-mail digitando o código que enviamos.</li>
        <li>A senha é pessoal. Avise-nos se suspeitar de uso indevido; você pode trocar a senha em Minha conta ou em “Esqueci minha senha”.</li>
        <li>Você pode excluir a conta a qualquer momento em Minha conta. Reservas e contratações em andamento precisam ser concluídas ou canceladas antes.</li>
      </ul>
    ) },
    { id: "papel", title: "O papel da Planfest", body: (
      <>
        <p>A Planfest aproxima clientes e fornecedores independentes e oferece ferramentas de planejamento. Os serviços da festa são prestados pelos fornecedores, que definem preço, condições e forma de pagamento nas propostas e respondem pela execução, pela qualidade e pelas licenças e autorizações exigidas para a sua atividade.</p>
        <p>Nesta versão a Planfest <strong>não processa pagamentos</strong> e não recebe valores em nome de fornecedores. Pagamentos são combinados diretamente entre as partes. Desconfie de qualquer pedido de pagamento feito “em nome da Planfest”.</p>
        <p>Nada nestes termos afasta direitos garantidos pelo Código de Defesa do Consumidor.</p>
      </>
    ) },
    { id: "etapas", title: "Estimativa, solicitação, proposta, reserva e contratação", body: (
      <ul>
        <li><strong>Estimativa:</strong> valores de referência calculados pela plataforma no planejamento. Não são orçamento, preço nem oferta de fornecedor.</li>
        <li><strong>Solicitação:</strong> pedido de orçamento enviado a um fornecedor. Não gera obrigação para nenhuma das partes.</li>
        <li><strong>Proposta:</strong> preço, itens incluídos, condições e validade definidos pelo fornecedor.</li>
        <li><strong>Reserva:</strong> criada quando o cliente aceita a proposta. O fornecedor tem {BOOKING_CONFIRM_HOURS} horas para confirmar ou liberar a data.</li>
        <li><strong>Contratação confirmada:</strong> quando o fornecedor confirma a reserva. A partir daí os dois passam a ver o contato um do outro. Cancelamentos e reembolsos seguem as condições da proposta e a lei.</li>
      </ul>
    ) },
    { id: "ia", title: "Assistente de IA", body: (
      <ul>
        <li>A assistente ajuda a organizar ideias, sugere a divisão do orçamento e indica fornecedores cadastrados. Ela pode errar: confira datas, quantidades e valores antes de decidir.</li>
        <li>Os números do planejamento vêm do nosso servidor e são sempre estimativas. A IA não inventa fornecedores, preços, avaliações ou disponibilidade.</li>
        <li>Para conversar com a assistente é preciso ter conta. Há um limite de mensagens por conta, mostrado na tela de planejamento.</li>
        <li>Não use a assistente para pedir conteúdo ilegal, ofensivo ou que não tenha relação com a festa.</li>
      </ul>
    ) },
    { id: "fornecedores", title: "Regras para fornecedores", body: (
      <ul>
        <li>Informe CPF ou CNPJ válido, dados de contato reais, o endereço da sua base com CEP, as cidades que você realmente atende e só serviços que você presta de fato, em até 3 categorias.</li>
        <li>Responda pela plataforma às mensagens da equipe Planfest sobre o seu cadastro (dados que faltam, documentos, correções).</li>
        <li>Publique apenas fotos suas ou que você tenha direito de usar. Ao publicá-las, você autoriza a Planfest a exibi-las no seu perfil e nas recomendações, enquanto o perfil existir.</li>
        <li>Responda às solicitações com propostas claras (preço total, itens incluídos, condições, validade) e mantenha a agenda atualizada.</li>
        <li>Use os dados dos clientes (nome, contato, dados do evento) só para responder à solicitação e prestar o serviço contratado. Não os repasse nem os use para outras finalidades, como listas de divulgação, e proteja-os como exige a LGPD.</li>
        <li>Cumpra o Código de Defesa do Consumidor, as normas sanitárias e de segurança da sua atividade e a proibição de vender ou servir bebida alcoólica a menores de 18 anos.</li>
        <li>O perfil só aparece no catálogo depois de aprovado pela administração. O selo “verificado” indica que conferimos documento e contato; não é garantia sobre o serviço.</li>
      </ul>
    ) },
    { id: "clientes", title: "Regras para clientes", body: (
      <ul>
        <li>Descreva o evento com informações verdadeiras e envie solicitações só quando tiver interesse real.</li>
        <li>Responda às propostas e cancele pela plataforma quando desistir, para liberar a agenda do fornecedor.</li>
      </ul>
    ) },
    { id: "pagina-evento", title: "Página do evento, convites e presentes", body: (
      <ul>
        <li>Você é responsável pelo conteúdo da sua página (textos e fotos) e só deve cadastrar convidados que esperam receber o convite. Fotos de crianças: publique só o necessário e com autorização de quem responde por elas.</li>
        <li>Quem tem o link do convite vê a página publicada e pode responder. Cada presença confirmada pelo link depende da sua aprovação. Você pode trocar o link ou voltar a página para rascunho a qualquer momento.</li>
        <li>Presentes em dinheiro são feitos por Pix diretamente para a chave que você informar, e o convidado anexa o comprovante. <strong>A Planfest não recebe, não guarda, não repassa e não cobra taxa sobre esses valores</strong> e não garante que um comprovante é verdadeiro: em caso de dúvida, confira no seu banco. Informe só uma chave Pix sua. Os comprovantes têm dados pessoais de quem pagou: use-os só para identificar o presente.</li>
        <li>Vídeos entram por link do YouTube, Vimeo ou Google Drive: publique só vídeos seus ou com autorização de quem aparece neles.</li>
        <li>A página, os convidados e os presentes informados são apagados quando você apagar a página ou excluir a conta e, de qualquer forma, 12 meses depois da data da festa.</li>
      </ul>
    ) },
    { id: "conduta", title: "Condutas proibidas", body: (
      <ul>
        <li>Fraude, falsidade, uso de dados de terceiros ou contas falsas.</li>
        <li>Assédio, discriminação, conteúdo ofensivo, ilegal ou que viole direitos de terceiros.</li>
        <li>Tentar burlar limites, acessar contas alheias, copiar dados da plataforma em massa ou atacar o site.</li>
        <li>Avaliações falsas ou compradas.</li>
      </ul>
    ) },
    { id: "avaliacoes", title: "Avaliações e reclamações", body: (
      <p>Só avalia quem concluiu uma contratação pela plataforma, uma vez por contratação. As avaliações passam por moderação e podem ser removidas se violarem estes termos. Reclamações são analisadas pela administração, que pode pedir informações às duas partes.</p>
    ) },
    { id: "moderacao", title: "Suspensão e encerramento", body: (
      <p>Podemos recusar, suspender ou encerrar contas e perfis que violem estes termos ou a lei, ou que representem risco a outras pessoas. Sempre que possível avisaremos o motivo e daremos oportunidade de resposta pelo suporte.</p>
    ) },
    { id: "responsabilidade", title: "Responsabilidades", body: (
      <>
        <p>A Planfest se esforça para manter o site disponível e seguro, mas pode haver interrupções para manutenção ou por falhas de terceiros. A Planfest responde pelos serviços que ela própria presta (a plataforma), nos limites da lei; cada fornecedor responde pelos serviços que presta.</p>
        <p>Conteúdos publicados por usuários (descrições, fotos, mensagens, avaliações) são de responsabilidade de quem os publicou. Denuncie conteúdo irregular pelo suporte; analisaremos e, se for o caso, removeremos.</p>
      </>
    ) },
    { id: "privacidade", title: "Privacidade", body: <p>O tratamento de dados pessoais segue a <Link href="/privacidade" className="font-semibold text-pitanga">política de privacidade</Link>, que faz parte destes termos.</p> },
    { id: "alteracoes", title: "Alterações", body: <p>Podemos atualizar estes termos. Mudanças relevantes serão avisadas no site e por e-mail com antecedência; se você não concordar, pode excluir sua conta. Versão em vigor: {TERMS_VERSION}.</p> },
    { id: "foro", title: "Lei aplicável e foro", body: <p>Aplica-se a lei brasileira. Para clientes consumidores, o foro é o do seu domicílio. Para fornecedores, fica eleito o foro da Comarca da Capital do Estado do Rio de Janeiro.</p> },
  ];

  const enSections: LegalSection[] = [
    { id: "who", title: "Who we are", body: <>{who}<p>These terms apply to customers (people organizing a party) and vendors (people providing party services). By creating an account you accept these terms and acknowledge the <Link href="/privacidade" className="font-semibold text-pitanga">privacy policy</Link>.</p></> },
    { id: "account", title: "Account", body: <ul><li>You must be 18 or older.</li><li>Information must be true and up to date. You confirm your email with the code we send.</li><li>Your password is personal. Change it in My account or via “Forgot password”.</li><li>You can delete your account at any time in My account; reservations and bookings in progress must be completed or cancelled first.</li></ul> },
    { id: "role", title: "Planfest’s role", body: <><p>Planfest connects customers with independent vendors and offers planning tools. Vendors provide the services and set price, terms and payment in their proposals.</p><p>In this version Planfest <strong>does not process payments</strong>. Payments are arranged directly between the parties. Nothing here limits rights under Brazil’s Consumer Protection Code.</p></> },
    { id: "stages", title: "Estimate, request, proposal, reservation and booking", body: <ul><li><strong>Estimate:</strong> reference amounts calculated by the platform — not a quote.</li><li><strong>Request:</strong> a quote request; no obligation for either party.</li><li><strong>Proposal:</strong> price, items, terms and validity set by the vendor.</li><li><strong>Reservation:</strong> created when the customer accepts; the vendor has {BOOKING_CONFIRM_HOURS} hours to confirm or release the date.</li><li><strong>Confirmed booking:</strong> once the vendor confirms; both parties then see each other’s contact details.</li></ul> },
    { id: "ai", title: "AI assistant", body: <ul><li>The assistant may make mistakes: check dates, quantities and amounts.</li><li>Plan numbers come from our server and are always estimates. The AI never invents vendors, prices, reviews or availability.</li><li>You need an account to chat with the assistant. There is a per-account message limit shown on the planning screen.</li></ul> },
    { id: "vendors", title: "Vendor rules", body: <ul><li>Provide a valid CPF or CNPJ, real contact details, your base address with CEP, the cities you actually serve and only services you actually provide, in up to 3 categories.</li><li>Reply on the platform to messages from the Planfest team about your profile.</li><li>Publish only photos you own or may use; you authorize Planfest to display them while your profile exists.</li><li>Send clear proposals and keep your calendar up to date.</li><li>Use customer data only to answer the request and provide the service; don’t share it or use it for other purposes, such as mailing lists.</li><li>Comply with consumer, health and safety rules and never sell or serve alcohol to anyone under 18.</li><li>Profiles appear only after approval. The “verified” badge means we checked ID and contact; it is not a guarantee of the service.</li></ul> },
    { id: "customers", title: "Customer rules", body: <ul><li>Describe the event truthfully and send requests only when genuinely interested.</li><li>Cancel through the platform when you give up, to free the vendor’s calendar.</li></ul> },
    { id: "event-page", title: "Event page, invitations and gifts", body: <ul><li>You are responsible for your page's content (text and photos) and should only add guests who expect the invitation. Photos of children: publish only what is needed, with consent from whoever is responsible for them.</li><li>Anyone with the invitation link sees the published page and can reply. Each attendance confirmed through the link depends on your approval. You can replace the link or move the page back to draft at any time.</li><li>Cash gifts are paid by Pix straight to the key you provide, and the guest attaches the receipt. <strong>Planfest does not receive, hold, forward or charge any fee on these amounts</strong> and does not guarantee that a receipt is genuine: if in doubt, check with your bank. Only provide a Pix key of your own. Receipts contain the payer's personal data: use them only to identify the gift.</li><li>Videos are added by YouTube, Vimeo or Google Drive link: only publish your own videos or ones you have permission for.</li><li>The page, guests and reported gifts are deleted when you delete the page or your account and, in any case, 12 months after the party date.</li></ul> },
    { id: "conduct", title: "Prohibited conduct", body: <ul><li>Fraud, fake accounts or using someone else’s data.</li><li>Harassment, discrimination, illegal or offensive content.</li><li>Circumventing limits, accessing other accounts, scraping or attacking the site.</li><li>Fake or paid reviews.</li></ul> },
    { id: "reviews", title: "Reviews and complaints", body: <p>Only customers who completed a booking can review it, once. Reviews are moderated and may be removed if they break these terms.</p> },
    { id: "suspension", title: "Suspension", body: <p>We may refuse, suspend or close accounts that break these terms or the law. Whenever possible we will explain why and give you a chance to respond.</p> },
    { id: "liability", title: "Liability", body: <p>Planfest is responsible for the platform within the limits of the law; each vendor is responsible for the services it provides. User content is the responsibility of whoever posted it — report irregular content to support.</p> },
    { id: "changes", title: "Changes, law and venue", body: <p>Relevant changes will be announced in advance on the site and by email. Brazilian law applies; consumers may sue in their own domicile; for vendors, the courts of the City of Rio de Janeiro. Current version: {TERMS_VERSION}.</p> },
  ];

  return pt ? (
    <LegalDoc title="Termos de uso" updated="Em vigor desde 1º de dezembro de 2026." intro={<p>Regras para usar a Planfest, escritas de forma direta. Leia junto com a política de privacidade.</p>} sections={ptSections} />
  ) : (
    <LegalDoc title="Terms of use" updated="Effective December 1, 2026." note="Translation for convenience. The Portuguese version prevails." intro={<p>Rules for using Planfest, written plainly.</p>} sections={enSections} />
  );
}
