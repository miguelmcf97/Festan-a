import type { Metadata } from "next";
import Link from "next/link";
import clsx from "clsx";
import { Search, SlidersHorizontal, Sparkles } from "lucide-react";
import { ProviderCard } from "@/components/provider-card";
import { ResponsiveSheet, SheetTrigger } from "@/components/mobile-sheet";
import { Button, EmptyState, Input, LinkButton, PageTitle, Select } from "@/components/ui";
import { listActiveCategories, listLocations, providerCountByCategory, searchProviders } from "@/server/services/search";
import { categoryName, groupName } from "@/lib/i18n";
import { locationLabel } from "@/lib/format";
import { getT } from "@/server/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Fornecedores para festas no Rio", "Party vendors in Rio") };
}
export const dynamic = "force-dynamic";

type SP = { categoria?: string; local?: string; data?: string; convidados?: string; q?: string; verificados?: string };

export default async function Fornecedores({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { lang, t } = await getT();
  const [cats, locs, counts] = await Promise.all([listActiveCategories(), listLocations(), providerCountByCategory()]);
  const guests = sp.convidados ? Number.parseInt(sp.convidados, 10) : null;
  const date = sp.data && /^\d{4}-\d{2}-\d{2}$/.test(sp.data) ? sp.data : null;
  const res = await searchProviders({
    categorySlugs: sp.categoria ? [sp.categoria] : undefined,
    locationId: sp.local || null,
    date,
    guests: guests && guests > 0 ? guests : null,
    query: sp.q,
    verifiedOnly: sp.verificados === "1",
    limit: 50,
    lang,
  });
  const cat = cats.find((c) => c.slug === sp.categoria);
  const excludedTotal = res.excluded.outOfArea + res.excluded.unavailable + res.excluded.capacity;
  // Filtros além de categoria e busca (que já aparecem na tela do celular)
  const activeFilters = [sp.local, date, guests && guests > 0 ? guests : null, sp.verificados === "1" ? 1 : null].filter(Boolean).length;
  const qsWith = (patch: Partial<SP>) => {
    const qs = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter((e): e is [string, string] => Boolean(e[1])));
    const q = qs.toString();
    return `/fornecedores${q ? `?${q}` : ""}`;
  };
  const withVendors = cats.filter((c) => (counts.get(c.id) ?? 0) > 0);

  return (
    <div className="mx-auto max-w-6xl px-4 pt-5 md:pt-8">
      <div className="max-md:[&_p]:hidden">
        <PageTitle
          title={cat ? categoryName(cat, lang) : t("Fornecedores", "Vendors")}
          subtitle={t("Empresas e profissionais aprovados pela Planfest na Região Metropolitana do Rio. Informe bairro e data para ver só quem atende você.", "Businesses and professionals approved by Planfest in the Rio de Janeiro metro area. Enter a neighborhood and date to see only those who can serve you.")}
          actions={<div className="hidden md:block"><LinkButton href="/planejar" variant="dark">{t("Não sei o que contratar — planejar com IA", "Not sure what to book — plan with AI")}</LinkButton></div>}
        />
      </div>

      {/* Celular: busca rápida + botão de filtros + categorias em chips (o formulário completo abre em folha) */}
      <div className="sticky top-[var(--header-h)] z-20 -mx-4 bg-white/95 px-4 pb-2 pt-1 backdrop-blur md:hidden">
        <form role="search" aria-label={t("Buscar fornecedores", "Search vendors")} className="flex gap-2">
          {sp.categoria && <input type="hidden" name="categoria" value={sp.categoria} />}
          {sp.local && <input type="hidden" name="local" value={sp.local} />}
          {date && <input type="hidden" name="data" value={date} />}
          {sp.convidados && <input type="hidden" name="convidados" value={sp.convidados} />}
          {sp.verificados && <input type="hidden" name="verificados" value={sp.verificados} />}
          <label htmlFor="f-q-m" className="sr-only">{t("Buscar por nome ou termo", "Search by name or keyword")}</label>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink-soft" aria-hidden />
            <input id="f-q-m" name="q" type="search" enterKeyHint="search" defaultValue={sp.q ?? ""} placeholder={t("Buscar fornecedor ou serviço", "Search vendor or service")} className="h-12 w-full rounded-full border border-line bg-surface pl-11 pr-4 text-base placeholder:text-ink-soft/70 focus:border-ink focus:bg-white focus:outline-none" />
          </div>
          <SheetTrigger target="filtros" className="relative grid size-12 shrink-0 place-items-center rounded-full border border-line bg-white" aria-label={t(`Filtros${activeFilters ? `, ${activeFilters} ativos` : ""}`, `Filters${activeFilters ? `, ${activeFilters} active` : ""}`)}>
            <SlidersHorizontal className="size-5" aria-hidden />
            {activeFilters > 0 && <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-pitanga text-[11px] font-bold text-white" aria-hidden>{activeFilters}</span>}
          </SheetTrigger>
        </form>
        <ul className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4" aria-label={t("Categorias", "Categories")}>
          {[{ slug: undefined as string | undefined, label: t("Todas", "All") }, ...withVendors.map((c) => ({ slug: c.slug, label: categoryName(c, lang) }))].map((c) => {
            const on = (sp.categoria ?? undefined) === c.slug;
            return (
              <li key={c.slug ?? "all"} className="shrink-0">
                <Link href={qsWith({ categoria: c.slug })} aria-current={on ? "page" : undefined} className={clsx("inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold", on ? "bg-ink text-white" : "bg-surface text-ink")}>
                  {c.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <ResponsiveSheet id="filtros" title={t("Filtros", "Filters")} closeOnSubmit>
      <form className="grid gap-3 rounded-2xl bg-surface p-0 max-md:bg-transparent md:p-4 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_0.9fr_0.8fr_auto]" role="search" aria-label={t("Filtrar fornecedores", "Filter vendors")}>
        <div>
          <label htmlFor="f-cat" className="text-xs font-semibold">{t("Categoria", "Category")}</label>
          <Select id="f-cat" name="categoria" defaultValue={sp.categoria ?? ""}>
            <option value="">{t("Todas", "All")}</option>
            {[...new Set(cats.map((c) => c.group))].map((g) => (
              <optgroup key={g} label={groupName(g, lang)}>
                {cats.filter((c) => c.group === g).map((c) => <option key={c.slug} value={c.slug}>{categoryName(c, lang)}{counts.get(c.id) ? "" : ` (${t("em breve", "coming soon")})`}</option>)}
              </optgroup>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="f-loc" className="text-xs font-semibold">{t("Bairro ou cidade da festa", "Party neighborhood or city")}</label>
          <Select id="f-loc" name="local" defaultValue={sp.local ?? ""}>
            <option value="">{t("Qualquer lugar", "Anywhere")}</option>
            {[...new Set(locs.map((l) => l.city))].map((city) => (
              <optgroup key={city} label={city}>
                {/* nome + cidade: com o select fechado, "Centro" sozinho não diz qual das 7 cidades */}
                {locs.filter((l) => l.city === city).map((l) => <option key={l.id} value={l.id}>{locationLabel(l)}</option>)}
              </optgroup>
            ))}
          </Select>
        </div>
        <div>
          <label htmlFor="f-date" className="text-xs font-semibold">{t("Data", "Date")}</label>
          <Input id="f-date" name="data" type="date" defaultValue={date ?? ""} />
        </div>
        <div>
          <label htmlFor="f-g" className="text-xs font-semibold">{t("Convidados", "Guests")}</label>
          <Input id="f-g" name="convidados" type="number" min={1} max={5000} defaultValue={sp.convidados ?? ""} />
        </div>
        <div>
          <label htmlFor="f-q" className="text-xs font-semibold">{t("Buscar", "Search")}</label>
          <Input id="f-q" name="q" defaultValue={sp.q ?? ""} placeholder={t("Nome ou termo", "Name or keyword")} />
        </div>
        <div className="flex flex-col justify-end gap-2 max-md:mt-1">
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold md:min-h-0 md:text-xs"><input type="checkbox" name="verificados" value="1" defaultChecked={sp.verificados === "1"} className="size-5 accent-pitanga md:size-auto" />{t("Só verificados", "Verified only")}</label>
          <Button type="submit" variant="dark" size="sm" className="max-md:h-12 max-md:text-base">
            <span className="md:hidden">{t("Ver resultados", "Show results")}</span>
            <span className="hidden md:inline">{t("Filtrar", "Filter")}</span>
          </Button>
          {(activeFilters > 0 || sp.categoria || sp.q) && <Link href="/fornecedores" className="inline-flex min-h-11 items-center justify-center text-sm font-semibold text-ink-soft md:hidden">{t("Limpar filtros", "Clear filters")}</Link>}
        </div>
      </form>
      </ResponsiveSheet>

      <p className="mt-3 text-sm text-ink-soft md:mt-5" aria-live="polite">
        {res.providers.length} {res.providers.length === 1 ? t("fornecedor encontrado", "vendor found") : t("fornecedores encontrados", "vendors found")}
        {excludedTotal > 0 && ` · ${excludedTotal} ${t("ocultos por área de atendimento, data ou capacidade", "hidden by service area, date or capacity")}`}
      </p>

      {res.providers.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            title={t("Nenhum fornecedor com esses filtros", "No vendors match these filters")}
            body={t("Tente outra data, um bairro vizinho ou remova a categoria. Ainda estamos formando a rede de fornecedores em algumas regiões.", "Try another date, a nearby neighborhood or remove the category. We are still building the vendor network in some areas.")}
            action={<Link href="/fornecedores" className="font-semibold text-pitanga">{t("Limpar filtros", "Clear filters")}</Link>}
          />
        </div>
      ) : (
        <div className="mt-3 grid gap-3 sm:mt-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {res.providers.map((p) => (
            <ProviderCard
              key={p.id}
              rowOnMobile
              p={p}
              action={<LinkButton href={`/fornecedores/${p.slug}#orcamento`} variant="outline" size="sm" className="w-full">{t("Solicitar orçamento", "Request a quote")}</LinkButton>}
            />
          ))}
        </div>
      )}

      <Link href="/planejar" className="mt-6 flex items-center gap-3 rounded-2xl bg-ink p-4 text-white md:hidden">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pitanga"><Sparkles className="size-5" aria-hidden /></span>
        <span>
          <span className="block font-bold">{t("Não sabe o que contratar?", "Not sure what to book?")}</span>
          <span className="block text-sm text-white/80">{t("A IA monta o plano e indica fornecedores.", "The AI builds the plan and suggests vendors.")}</span>
        </span>
      </Link>
    </div>
  );
}
