/**
 * Proteção do banco de produção no build da Netlify.
 *
 *   tsx scripts/db-guard.ts check   → antes das migrações
 *   tsx scripts/db-guard.ts mark    → depois das migrações (só no deploy de produção)
 *
 * O deploy de produção grava `app_meta.environment = production` no banco que usa.
 * Um deploy de prévia (deploy preview / branch deploy) que aponte para esse mesmo banco é
 * interrompido ANTES de qualquer migração ou seed — a prévia precisa de um banco próprio
 * (ex.: uma branch do Neon), configurado em DATABASE_URL no contexto "Deploy Previews".
 *
 * Exceção consciente: ALLOW_PREVIEW_ON_PRODUCTION_DB=1 no contexto de prévia (não recomendado).
 * A Netlify define CONTEXT = production | deploy-preview | branch-deploy | dev.
 */
import postgres from "postgres";
import { normalizeDbUrl } from "../src/lib/db-url";

const mode = process.argv[2];
const context = process.env.CONTEXT ?? null;
const isProductionBuild = context === "production" || (!context && process.env.APP_ENV === "production");

function host(url: string) {
  try {
    return new URL(url).host.replace(/^[^.]+/, (h) => `${h.slice(0, 16)}…`);
  } catch {
    return "(endereço inválido)";
  }
}

async function main() {
  if (mode !== "check" && mode !== "mark") {
    console.error("Uso: tsx scripts/db-guard.ts check|mark");
    process.exit(2);
  }
  const url = normalizeDbUrl(process.env.DATABASE_URL);
  const sql = postgres(url, { max: 1, prepare: !url.includes("-pooler"), connect_timeout: 30 });
  try {
    const [{ exists }] = await sql<{ exists: boolean }[]>`select to_regclass('public.app_meta') is not null as exists`;
    const marked = exists ? (await sql<{ value: string }[]>`select value from app_meta where key = 'environment'`)[0]?.value ?? null : null;

    if (mode === "check") {
      console.log(`[db-guard] contexto: ${context ?? "(fora da Netlify)"} · banco: ${host(url)} · marcado como: ${marked ?? "nada"}`);
      if (isProductionBuild && process.env.APP_ENV !== "production") {
        console.warn("[db-guard] AVISO: deploy de produção sem APP_ENV=production. Defina APP_ENV=production no contexto Production da Netlify.");
      }
      if (!isProductionBuild && marked === "production") {
        if (process.env.ALLOW_PREVIEW_ON_PRODUCTION_DB === "1") {
          console.warn("[db-guard] AVISO: prévia usando o banco de PRODUÇÃO (ALLOW_PREVIEW_ON_PRODUCTION_DB=1). Migrações deste PR vão alterar a produção.");
          return;
        }
        console.error(
          [
            "",
            "[db-guard] BUILD INTERROMPIDO: este deploy não é de produção, mas a DATABASE_URL aponta para o banco de PRODUÇÃO.",
            "Migrações e seed de uma prévia não podem rodar no banco real.",
            "Como resolver: na Netlify, Project configuration → Environment variables → DATABASE_URL →",
            "use um valor diferente para \"Deploy Previews\" e \"Branch deploys\" (ex.: a branch \"preview\" do Neon)",
            "e APP_ENV=staging nesses contextos. Passo a passo em docs/ARQUITETURA_TECNICA.md (Bancos de produção e de prévia).",
            "",
          ].join("\n"),
        );
        process.exit(1);
      }
      return;
    }

    // mark
    if (!isProductionBuild) {
      console.log("[db-guard] prévia: nada a marcar.");
      return;
    }
    await sql`insert into app_meta (key, value, updated_at) values ('environment', 'production', now())
              on conflict (key) do update set value = 'production', updated_at = now()`;
    console.log("[db-guard] banco marcado como produção.");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((e) => {
  console.error("[db-guard] erro:", e instanceof Error ? e.message : e);
  process.exit(1);
});
