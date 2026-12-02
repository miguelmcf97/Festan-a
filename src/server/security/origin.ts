import "server-only";

/**
 * Confere se um POST veio do próprio site (cabeçalho Origin igual ao host). Defesa extra contra CSRF
 * nas rotas de API; as Server Actions do Next já fazem essa conferência sozinhas.
 * Requisições sem Origin (ex.: curl, apps de servidor) são aceitas — elas não carregam o cookie da vítima.
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
