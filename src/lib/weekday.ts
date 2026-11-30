/**
 * Confere se o dia da semana citado num texto ("sábado", "numa sexta-feira") bate com a data do evento.
 * Usado no chat da IA e nos formulários de pedido de orçamento para alertar antes do envio.
 */
import type { Lang } from "./i18n";

const NAMES_PT = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const NAMES_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Sábado e domingo são inequívocos. Os demais precisam de "-feira" ou de um contexto de dia
// ("na sexta", "numa quinta", "próxima segunda") para não confundir com "segunda opção", "quinta vez".
const CTX = "(?:na|numa|nesta|nessa|proxima|pela|toda|todas as|dia de|em uma|uma)\\s+";
const PATTERNS: [RegExp, number][] = [
  [/\bdomingos?\b/, 0],
  [new RegExp(`\\bsegunda[- ]feira\\b|${CTX}segunda\\b`), 1],
  [new RegExp(`\\bterca[- ]feira\\b|${CTX}terca\\b`), 2],
  [new RegExp(`\\bquarta[- ]feira\\b|${CTX}quarta\\b`), 3],
  [new RegExp(`\\bquinta[- ]feira\\b|${CTX}quinta\\b`), 4],
  [new RegExp(`\\bsexta[- ]feira\\b|${CTX}sexta\\b`), 5],
  [/\bsabados?\b/, 6],
  [/\bsundays?\b/, 0],
  [/\bmondays?\b/, 1],
  [/\btuesdays?\b/, 2],
  [/\bwednesdays?\b/, 3],
  [/\bthursdays?\b/, 4],
  [/\bfridays?\b/, 5],
  [/\bsaturdays?\b/, 6],
];

/** Dias da semana citados no texto (0 = domingo). */
export function mentionedWeekdays(text: string): number[] {
  const t = norm(text);
  const out = new Set<number>();
  for (const [re, d] of PATTERNS) if (re.test(t)) out.add(d);
  return [...out];
}

export function weekdayOf(isoDate: string): number {
  return new Date(`${isoDate}T12:00:00Z`).getUTCDay();
}

export function weekdayName(day: number, lang: Lang = "pt") {
  return (lang === "en" ? NAMES_EN : NAMES_PT)[day];
}

/**
 * Alerta quando o texto cita um dia da semana que não é o da data (ex.: "sábado" com 22/01/2027, que é sexta).
 * Retorna null quando não há dia citado, quando há mais de um (texto ambíguo) ou quando bate.
 */
export function weekdayMismatch(text: string, isoDate: string | null | undefined, lang: Lang = "pt"): string | null {
  if (!text || !isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const days = mentionedWeekdays(text);
  if (days.length !== 1) return null;
  const actual = weekdayOf(isoDate);
  if (days[0] === actual) return null;
  const [y, m, d] = isoDate.split("-");
  const shown = lang === "en" ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
  return lang === "en"
    ? `Heads up: ${shown} is a ${weekdayName(actual, "en")}, not a ${weekdayName(days[0], "en")}. Please check the date.`
    : `Atenção: ${shown} é ${weekdayName(actual)}, não ${weekdayName(days[0])}. Confira a data.`;
}
