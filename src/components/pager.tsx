import Link from "next/link";

/** Paginação simples por query string (?pagina=N), preservando os demais filtros. */
export function Pager({ basePath, params, page, pageSize, total, labels }: {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  total: number;
  labels: { prev: string; next: string; of: (from: number, to: number, total: number) => string; nav: string };
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const qs = new URLSearchParams(Object.entries({ ...params, pagina: p > 1 ? String(p) : undefined }).filter((e): e is [string, string] => Boolean(e[1])));
    const q = qs.toString();
    return `${basePath}${q ? `?${q}` : ""}`;
  };
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm" aria-label={labels.nav}>
      <span className="text-ink-soft">{labels.of(from, to, total)}</span>
      <span className="flex gap-2">
        {page > 1 ? <Link href={href(page - 1)} className="rounded-full border border-line px-3 py-1.5 font-semibold hover:border-ink">← {labels.prev}</Link> : <span className="rounded-full border border-line px-3 py-1.5 text-ink-soft opacity-50">← {labels.prev}</span>}
        {page < pages ? <Link href={href(page + 1)} className="rounded-full border border-line px-3 py-1.5 font-semibold hover:border-ink">{labels.next} →</Link> : <span className="rounded-full border border-line px-3 py-1.5 text-ink-soft opacity-50">{labels.next} →</span>}
      </span>
    </nav>
  );
}

export function pageParam(v: string | undefined): number {
  const n = Number.parseInt(v ?? "1", 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}
