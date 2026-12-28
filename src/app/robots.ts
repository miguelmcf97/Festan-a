import type { MetadataRoute } from "next";

/** Produção: indexa o site público e esconde áreas privadas. Outros ambientes: nada é indexado. */
export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  if (process.env.APP_ENV !== "production") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/painel", "/fornecedor/", "/notificacoes", "/api/", "/entrar", "/cadastrar", "/acesso-negado", "/convite/"] },
    sitemap: base ? `${base}/sitemap.xml` : undefined,
  };
}
