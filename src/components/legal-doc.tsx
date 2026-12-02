import type { ReactNode } from "react";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** Layout comum de termos e política: título, data de vigência, sumário e seções numeradas. */
export function LegalDoc({ title, intro, updated, sections, note }: { title: string; intro: ReactNode; updated: string; sections: LegalSection[]; note?: ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-4 pt-12 leading-relaxed [&_h2]:mt-10 [&_h2]:scroll-mt-24 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mt-5 [&_h3]:font-semibold [&_li]:mt-1.5 [&_p]:mt-3 [&_table]:mt-3 [&_td]:border-t [&_td]:border-line [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top [&_th]:pb-2 [&_th]:pr-3 [&_th]:text-left [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
      <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-ink-soft">{updated}</p>
      {note && <div className="mt-4 rounded-xl bg-maracuja-soft p-3 text-sm">{note}</div>}
      <div className="mt-4">{intro}</div>
      <nav aria-label="Sumário" className="mt-6 rounded-2xl bg-surface p-4 text-sm">
        <ol className="list-decimal space-y-1 pl-5">
          {sections.map((s) => (
            <li key={s.id}><a href={`#${s.id}`} className="hover:underline">{s.title}</a></li>
          ))}
        </ol>
      </nav>
      {sections.map((s, i) => (
        <section key={s.id}>
          <h2 id={s.id}>{i + 1}. {s.title}</h2>
          {s.body}
        </section>
      ))}
    </article>
  );
}

/** Mostra o valor configurado ou um marcador visível de pendência. */
export function Filled({ value, placeholder }: { value: string | null; placeholder: string }) {
  return value ? <>{value}</> : <mark className="rounded bg-maracuja-soft px-1">{placeholder}</mark>;
}
