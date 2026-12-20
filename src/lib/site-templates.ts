/**
 * Modelos da página do evento: cada tipo de festa tem tipografia, paletas, abertura (hero), ornamentos e textos próprios.
 * Casamento e 15 anos pedem elegância (serifa, respiro, tons suaves); festa infantil e chá pedem cor e formas
 * arredondadas; aniversário adulto é moderno e ousado; corporativo é sóbrio. O conteúdo é do anfitrião; aqui só a forma.
 */

export type Palette = { pt: string; en: string; bg: string; surface: string; ink: string; muted: string; accent: string; accent2: string; onAccent: string };
export type Hero = "fullbleed" | "playful" | "split" | "framed";
export type Ornament = "lines" | "confetti" | "sparkles" | "clouds" | "none";
type Copy = { pt: string; en: string };

export type SiteTemplate = {
  key: TemplateKey;
  pt: string;
  en: string;
  hint: Copy;
  display: string; // fonte dos títulos
  body: string; // fonte do texto
  script?: string; // fonte cursiva para nomes (casamento, 15 anos)
  displayWeight: number;
  radius: string; // arredondamento dos cartões
  hero: Hero;
  ornament: Ornament;
  palettes: Record<string, Palette>;
  copy: {
    eyebrow: Copy; // frase acima do título na abertura
    story: Copy;
    schedule: Copy;
    venue: Copy;
    photos: Copy;
    videos: Copy;
    rsvp: Copy;
    rsvpIntro: Copy;
    gifts: Copy;
    giftsIntro: Copy;
    closing: Copy;
  };
  giftsByDefault: boolean;
};

const CORMORANT = "'Cormorant Garamond Variable', Georgia, serif";
const PLAYFAIR = "'Playfair Display Variable', Georgia, serif";
const FREDOKA = "'Fredoka Variable', 'Figtree Variable', system-ui, sans-serif";
const QUICKSAND = "'Quicksand Variable', 'Figtree Variable', system-ui, sans-serif";
const BRICOLAGE = "'Bricolage Grotesque Variable', system-ui, sans-serif";
const FIGTREE = "'Figtree Variable', system-ui, sans-serif";
const VIBES = "'Great Vibes', cursive";

const p = (pt: string, en: string, bg: string, surface: string, ink: string, muted: string, accent: string, accent2: string, onAccent = "#FFFFFF"): Palette => ({ pt, en, bg, surface, ink, muted, accent, accent2, onAccent });

export const TEMPLATES = {
  casamento: {
    key: "casamento",
    pt: "Casamento",
    en: "Wedding",
    hint: { pt: "Serifa elegante, nomes em letra cursiva, muito respiro", en: "Elegant serif, names in script, lots of white space" },
    display: CORMORANT,
    body: QUICKSAND,
    script: VIBES,
    displayWeight: 500,
    radius: "0.75rem",
    hero: "fullbleed",
    ornament: "lines",
    palettes: {
      marfim: p("Marfim e dourado", "Ivory and gold", "#FBF8F3", "#FFFFFF", "#3B3127", "#7A6D60", "#A8875B", "#E9DFD0"),
      salvia: p("Verde sálvia", "Sage green", "#F3F5EF", "#FFFFFF", "#2F3A2E", "#667263", "#6F8461", "#DCE3D4"),
      rose: p("Rosé", "Blush", "#FBF3F1", "#FFFFFF", "#46302E", "#86706C", "#B9786F", "#F1DCD6"),
      noite: p("Noite e champanhe", "Night and champagne", "#17181F", "#22242D", "#F3EEE6", "#B9B2A6", "#C9A96E", "#2E3039", "#17181F"),
    },
    copy: {
      eyebrow: { pt: "Vamos nos casar", en: "We're getting married" },
      story: { pt: "Nossa história", en: "Our story" },
      schedule: { pt: "Programação", en: "Schedule" },
      venue: { pt: "Cerimônia e recepção", en: "Ceremony and reception" },
      photos: { pt: "Nossos momentos", en: "Our moments" },
      videos: { pt: "Para assistir", en: "Watch" },
      rsvp: { pt: "Confirme sua presença", en: "Kindly reply" },
      rsvpIntro: { pt: "Vamos amar celebrar com você. Conte se vem e com quem.", en: "We'd love to celebrate with you. Let us know if you're coming and with whom." },
      gifts: { pt: "Lista de presentes", en: "Gift registry" },
      giftsIntro: { pt: "Sua presença é o nosso maior presente. Se quiser nos presentear, escolha uma cota abaixo: o valor vai por Pix, direto para nós.", en: "Your presence is our greatest gift. If you'd like to give us something, pick an option below: it goes by Pix, straight to us." },
      closing: { pt: "Com amor,", en: "With love," },
    },
    giftsByDefault: true,
  },
  quinze: {
    key: "quinze",
    pt: "15 anos",
    en: "Quinceañera",
    hint: { pt: "Glamour: serifa de revista, brilhos e tons de festa", en: "Glamour: magazine serif, sparkles and party tones" },
    display: PLAYFAIR,
    body: QUICKSAND,
    script: VIBES,
    displayWeight: 600,
    radius: "1rem",
    hero: "fullbleed",
    ornament: "sparkles",
    palettes: {
      rosa: p("Rosa e dourado", "Pink and gold", "#FFF3F6", "#FFFFFF", "#3E1E2B", "#8A6573", "#C2185B", "#F8D7E2"),
      lilas: p("Lilás", "Lilac", "#F6F1FF", "#FFFFFF", "#2E2147", "#73688A", "#7E57C2", "#E4D9F7"),
      azul: p("Azul serenity", "Serenity blue", "#EFF5FC", "#FFFFFF", "#1E2C45", "#5F6E86", "#3F6FB5", "#D6E4F5"),
      gala: p("Noite de gala", "Gala night", "#140F1E", "#1F182C", "#F6EEF8", "#B6A8BD", "#E8B4D0", "#2B2238", "#140F1E"),
    },
    copy: {
      eyebrow: { pt: "Meus 15 anos", en: "My 15th birthday" },
      story: { pt: "Um pouco sobre mim", en: "A little about me" },
      schedule: { pt: "Programação", en: "Schedule" },
      venue: { pt: "Onde vai ser", en: "Where" },
      photos: { pt: "Fotos", en: "Photos" },
      videos: { pt: "Vídeos", en: "Videos" },
      rsvp: { pt: "Confirme sua presença", en: "RSVP" },
      rsvpIntro: { pt: "Essa noite só fica completa com você. Me conta se vem!", en: "The night is only complete with you. Let me know if you're coming!" },
      gifts: { pt: "Presentes", en: "Gifts" },
      giftsIntro: { pt: "Sua presença já é um presentão! Se quiser me presentear, escolha uma opção abaixo: vai por Pix, direto para minha família.", en: "Your presence is already a great gift! If you'd like to give me something, pick an option below: it goes by Pix, straight to my family." },
      closing: { pt: "Com carinho,", en: "With love," },
    },
    giftsByDefault: true,
  },
  infantil: {
    key: "infantil",
    pt: "Festa infantil",
    en: "Kids' party",
    hint: { pt: "Letras redondas, confetes e cores vivas", en: "Rounded letters, confetti and bright colors" },
    display: FREDOKA,
    body: FREDOKA,
    displayWeight: 650,
    radius: "1.75rem",
    hero: "playful",
    ornament: "confetti",
    palettes: {
      arcoiris: p("Arco-íris", "Rainbow", "#FFF8E8", "#FFFFFF", "#2A1846", "#6B5B85", "#FF5C8A", "#3FB6E8"),
      safari: p("Safári", "Safari", "#F7F1E1", "#FFFFFF", "#3A2A16", "#7B6A52", "#E07A2E", "#7DAA4F"),
      oceano: p("Fundo do mar", "Under the sea", "#EAF7FB", "#FFFFFF", "#0F2E45", "#4F6E82", "#1E88C8", "#FFB74D"),
      espaco: p("Espacial", "Outer space", "#141B3D", "#1E2752", "#F4F6FF", "#AEB6D8", "#FFC23D", "#7C5CFF", "#141B3D"),
    },
    copy: {
      eyebrow: { pt: "Você está convidado!", en: "You're invited!" },
      story: { pt: "Sobre a festa", en: "About the party" },
      schedule: { pt: "O que vai ter", en: "What's happening" },
      venue: { pt: "Onde é a festa", en: "Where's the party" },
      photos: { pt: "Fotos", en: "Photos" },
      videos: { pt: "Vídeos", en: "Videos" },
      rsvp: { pt: "Vem brincar com a gente?", en: "Coming to play?" },
      rsvpIntro: { pt: "Conta pra gente se vem e quantas pessoas trazer.", en: "Let us know if you're coming and how many people you'll bring." },
      gifts: { pt: "Presentes", en: "Gifts" },
      giftsIntro: { pt: "O melhor presente é você na festa! Se quiser presentear, escolha uma opção abaixo: vai por Pix, direto para a família.", en: "The best gift is you at the party! If you'd like to give something, pick an option below: it goes by Pix, straight to the family." },
      closing: { pt: "Te esperamos,", en: "See you there," },
    },
    giftsByDefault: true,
  },
  cha: {
    key: "cha",
    pt: "Chá de bebê / revelação",
    en: "Baby shower / gender reveal",
    hint: { pt: "Tons pastel, nuvens e letras suaves", en: "Pastel tones, clouds and soft letters" },
    display: FREDOKA,
    body: QUICKSAND,
    displayWeight: 550,
    radius: "1.5rem",
    hero: "playful",
    ornament: "clouds",
    palettes: {
      menta: p("Menta", "Mint", "#F0FAF6", "#FFFFFF", "#1F3B33", "#5D7A70", "#3FA387", "#FFD8A8"),
      ceu: p("Céu", "Sky", "#EEF6FD", "#FFFFFF", "#1F3550", "#5F7690", "#5B9BD5", "#F8C8DC"),
      pessego: p("Pêssego", "Peach", "#FFF4EE", "#FFFFFF", "#4A2E24", "#8C6E62", "#E58A6B", "#BFE3D0"),
      lavanda: p("Lavanda", "Lavender", "#F5F1FD", "#FFFFFF", "#2E2447", "#6F6688", "#9A7FD1", "#FFE3A3"),
    },
    copy: {
      eyebrow: { pt: "Vem aí um bebê!", en: "A baby is on the way!" },
      story: { pt: "Nossa espera", en: "Our wait" },
      schedule: { pt: "Programação", en: "Schedule" },
      venue: { pt: "Onde vai ser", en: "Where" },
      photos: { pt: "Fotos", en: "Photos" },
      videos: { pt: "Vídeos", en: "Videos" },
      rsvp: { pt: "Confirme sua presença", en: "RSVP" },
      rsvpIntro: { pt: "Queremos você com a gente nesse dia. Conte se vem!", en: "We want you with us on this day. Let us know if you're coming!" },
      gifts: { pt: "Presentes para o bebê", en: "Gifts for the baby" },
      giftsIntro: { pt: "Se quiser ajudar no enxoval, escolha uma opção abaixo: o valor vai por Pix, direto para os pais.", en: "If you'd like to help with the baby's things, pick an option below: it goes by Pix, straight to the parents." },
      closing: { pt: "Com carinho,", en: "With love," },
    },
    giftsByDefault: true,
  },
  aniversario: {
    key: "aniversario",
    pt: "Aniversário",
    en: "Birthday",
    hint: { pt: "Moderno e ousado: letras grandes e cor forte", en: "Modern and bold: big type and strong color" },
    display: BRICOLAGE,
    body: FIGTREE,
    displayWeight: 800,
    radius: "1.25rem",
    hero: "split",
    ornament: "none",
    palettes: {
      pitanga: p("Pitanga", "Pitanga", "#FFF1EF", "#FFFFFF", "#2A1846", "#6B5B85", "#E5384F", "#FFC23D"),
      noite: p("Noite", "Night", "#1E1433", "#2A1F45", "#FBF7F2", "#C3B8D6", "#FFC23D", "#E5384F", "#1E1433"),
      tropical: p("Tropical", "Tropical", "#EFFAF5", "#FFFFFF", "#123B30", "#557367", "#0F8A68", "#FF8A3D"),
      neon: p("Neon", "Neon", "#0E0E12", "#1A1A21", "#F5F5F7", "#A9A9B5", "#D6FF3F", "#FF3FA4", "#0E0E12"),
    },
    copy: {
      eyebrow: { pt: "Bora comemorar!", en: "Let's celebrate!" },
      story: { pt: "Sobre a festa", en: "About the party" },
      schedule: { pt: "Programação", en: "Schedule" },
      venue: { pt: "Onde", en: "Where" },
      photos: { pt: "Fotos", en: "Photos" },
      videos: { pt: "Vídeos", en: "Videos" },
      rsvp: { pt: "Você vem?", en: "Are you coming?" },
      rsvpIntro: { pt: "Confirme sua presença e diga quem vem junto.", en: "RSVP and tell us who's coming with you." },
      gifts: { pt: "Presentes", en: "Gifts" },
      giftsIntro: { pt: "Sua presença é o melhor presente. Se quiser presentear, escolha uma opção abaixo: vai por Pix, direto para mim.", en: "Your presence is the best gift. If you'd like to give something, pick an option below: it goes by Pix, straight to me." },
      closing: { pt: "Te espero,", en: "See you," },
    },
    giftsByDefault: true,
  },
  corporativo: {
    key: "corporativo",
    pt: "Corporativo",
    en: "Corporate",
    hint: { pt: "Sóbrio e direto, ideal para confraternização e lançamento", en: "Clean and direct, for company parties and launches" },
    display: BRICOLAGE,
    body: FIGTREE,
    displayWeight: 700,
    radius: "0.75rem",
    hero: "fullbleed",
    ornament: "none",
    palettes: {
      grafite: p("Grafite", "Graphite", "#F5F6F8", "#FFFFFF", "#1C2230", "#5E6677", "#2F5BEA", "#DDE3EE"),
      marinho: p("Azul-marinho", "Navy", "#0F1A2E", "#17243D", "#F2F5FA", "#A9B4C8", "#5AC8FA", "#22314F", "#0F1A2E"),
      floresta: p("Floresta", "Forest", "#F2F6F3", "#FFFFFF", "#17302A", "#5A6F68", "#0F8A68", "#D9E6DF"),
    },
    copy: {
      eyebrow: { pt: "Convite", en: "Invitation" },
      story: { pt: "Sobre o evento", en: "About the event" },
      schedule: { pt: "Agenda", en: "Agenda" },
      venue: { pt: "Local", en: "Venue" },
      photos: { pt: "Fotos", en: "Photos" },
      videos: { pt: "Vídeos", en: "Videos" },
      rsvp: { pt: "Confirme sua participação", en: "Confirm your attendance" },
      rsvpIntro: { pt: "Informe se vai participar e se leva acompanhantes.", en: "Let us know if you'll attend and if you're bringing anyone." },
      gifts: { pt: "Contribuições", en: "Contributions" },
      giftsIntro: { pt: "Se quiser contribuir, escolha uma opção abaixo: o valor vai por Pix, direto para a organização.", en: "If you'd like to contribute, pick an option below: it goes by Pix, straight to the organizers." },
      closing: { pt: "Atenciosamente,", en: "Best regards," },
    },
    giftsByDefault: false,
  },
  classico: {
    key: "classico",
    pt: "Clássico",
    en: "Classic",
    hint: { pt: "Equilibrado, serve para qualquer festa", en: "Balanced, fits any party" },
    display: BRICOLAGE,
    body: FIGTREE,
    displayWeight: 750,
    radius: "1.5rem",
    hero: "framed",
    ornament: "none",
    palettes: {
      pitanga: p("Pitanga", "Pitanga", "#FFF1F0", "#FFFFFF", "#2A1846", "#6B5B85", "#E5384F", "#FFC23D"),
      folha: p("Folha", "Leaf", "#EAF7F1", "#FFFFFF", "#123B30", "#557367", "#0F8A68", "#FFC23D"),
      lavanda: p("Lavanda", "Lavender", "#F3EEFF", "#FFFFFF", "#2A1846", "#6B5B85", "#6B4BC8", "#FFC23D"),
      oceano: p("Oceano", "Ocean", "#EAF4FB", "#FFFFFF", "#12304A", "#56708A", "#1C6FA8", "#FFC23D"),
      noite: p("Noite", "Night", "#1E1433", "#2A1F45", "#FBF7F2", "#C3B8D6", "#FFC23D", "#E5384F", "#1E1433"),
    },
    copy: {
      eyebrow: { pt: "Você está convidado(a)", en: "You're invited" },
      story: { pt: "Sobre a festa", en: "About the party" },
      schedule: { pt: "Programação", en: "Schedule" },
      venue: { pt: "Local", en: "Venue" },
      photos: { pt: "Fotos", en: "Photos" },
      videos: { pt: "Vídeos", en: "Videos" },
      rsvp: { pt: "Confirme sua presença", en: "RSVP" },
      rsvpIntro: { pt: "Conte se você vem e com quem.", en: "Let us know if you're coming and with whom." },
      gifts: { pt: "Presentes", en: "Gifts" },
      giftsIntro: { pt: "Sua presença é o melhor presente. Se quiser nos presentear, escolha uma opção abaixo: o valor vai por Pix, direto para nós.", en: "Your presence is the best gift. If you'd like to give something, pick an option below: it goes by Pix, straight to us." },
      closing: { pt: "Com carinho,", en: "With love," },
    },
    giftsByDefault: true,
  },
} satisfies Record<string, Omit<SiteTemplate, "key"> & { key: string }>;

export type TemplateKey = keyof typeof TEMPLATES;
export const TEMPLATE_KEYS = Object.keys(TEMPLATES) as TemplateKey[];

export function templateOf(key: string | null | undefined): SiteTemplate {
  return (TEMPLATES[(key ?? "") as TemplateKey] ?? TEMPLATES.classico) as SiteTemplate;
}

/** Paleta do modelo; se a paleta salva não for desse modelo, usa a primeira. */
export function paletteOf(tpl: SiteTemplate, key: string | null | undefined): Palette & { key: string } {
  const k = key && key in tpl.palettes ? key : Object.keys(tpl.palettes)[0];
  return { key: k, ...tpl.palettes[k] };
}

/** Modelo sugerido a partir do tipo da festa planejada na Planfest. */
export function templateForEventType(type: string | null | undefined): TemplateKey {
  switch (type) {
    case "CASAMENTO": return "casamento";
    case "QUINZE_ANOS": return "quinze";
    case "ANIVERSARIO_INFANTIL": return "infantil";
    case "CHA_DE_BEBE":
    case "CHA_REVELACAO": return "cha";
    case "ANIVERSARIO":
    case "FORMATURA":
    case "TEMATICA": return "aniversario";
    case "CORPORATIVO": return "corporativo";
    default: return "classico";
  }
}
