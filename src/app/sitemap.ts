import type { MetadataRoute } from "next";
import { db } from "@/server/db";
import { providers } from "@/server/db/schema";
import { publicProviderWhere } from "@/server/services/providers";

export const dynamic = "force-dynamic";

/** Páginas públicas + perfis de fornecedores visíveis no catálogo. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.APP_URL ?? "").replace(/\/$/, "");
  if (!base || process.env.APP_ENV !== "production") return [];
  const provs = await db.select({ slug: providers.slug, updatedAt: providers.updatedAt }).from(providers).where(publicProviderWhere());
  const pages = ["", "/planejar", "/fornecedores", "/seja-fornecedor", "/termos", "/privacidade"].map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const }));
  return [...pages, ...provs.map((p) => ({ url: `${base}/fornecedores/${p.slug}`, lastModified: p.updatedAt ?? undefined }))];
}
