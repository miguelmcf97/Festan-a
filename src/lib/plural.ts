/** "1 reserva" / "3 reservas" — evita "1 reservas" e "avaliação(ões)" na interface. */
export function plural(n: number, one: string, many: string, locale = "pt-BR"): string {
  return `${n.toLocaleString(locale)} ${n === 1 ? one : many}`;
}
