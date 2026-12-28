import { NextResponse, type NextRequest } from "next/server";

/**
 * Proteção leve de rotas privadas: sem cookie de sessão → /entrar.
 * A autorização real (sessão válida + papel) é verificada no servidor em cada página/ação.
 * Convites (/convite/{token}) e a prévia da página do evento abrem "sozinhos" (sem cabeçalho e barra do app),
 * sem indexação e sem enviar o endereço (que contém o token) para outros sites.
 */
const PRIVATE = ["/painel", "/fornecedor", "/admin", "/notificacoes"];

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PRIVATE.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !req.cookies.has("pf_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/entrar";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  const standalone = pathname.startsWith("/convite/") || /^\/painel\/paginas\/[^/]+\/previa$/.test(pathname);
  if (standalone) {
    const headers = new Headers(req.headers);
    headers.set("x-pf-standalone", "1");
    const res = NextResponse.next({ request: { headers } });
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  }
  return NextResponse.next();
}

export const config = { matcher: ["/painel/:path*", "/fornecedor/:path*", "/admin/:path*", "/notificacoes", "/convite/:path*"] };
