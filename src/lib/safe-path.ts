/**
 * Aceita apenas caminhos internos ("/painel?x=1"). Recusa "//site", "/\\site", tabulações/quebras
 * (que o navegador remove, virando "//site") e qualquer URL absoluta — evita redirecionamento aberto.
 */
export function safeInternalPath(next: unknown): string | null {
  if (typeof next !== "string" || !next.startsWith("/") || next.length > 500) return null;
  if (next.startsWith("//") || next.includes("\\") || /[\u0000-\u001f\u007f\s]/.test(next)) return null;
  try {
    const u = new URL(next, "https://planfest.invalid");
    return u.host === "planfest.invalid" ? u.pathname + u.search + u.hash : null;
  } catch {
    return null;
  }
}
