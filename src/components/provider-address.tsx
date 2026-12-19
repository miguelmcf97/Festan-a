"use client";
import { useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { formatCep, onlyCepDigits } from "@/lib/cep";
import { LocationFields } from "./location-fields";
import { Field, Input } from "./ui";
import { useLang } from "./i18n-client";

type Addr = { cep?: string | null; addressLine?: string | null; addressNumber?: string | null; addressComplement?: string | null; city?: string; neighborhood?: string };

/**
 * Endereço da base do fornecedor: o CEP preenche rua, bairro e município (consulta em /api/cep).
 * Se a consulta falhar, tudo continua editável à mão. Rua, número e CEP são privados (só o fornecedor e a equipe veem);
 * no catálogo aparecem só bairro e município.
 */
export function AddressFields({ defaults = {}, errors = {} }: { defaults?: Addr; errors?: Record<string, string | undefined> }) {
  const { t } = useLang();
  const [cep, setCep] = useState(formatCep(defaults.cep));
  const [street, setStreet] = useState(defaults.addressLine ?? "");
  const [place, setPlace] = useState({ city: defaults.city ?? "", neighborhood: defaults.neighborhood ?? "", key: 0 });
  const [status, setStatus] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function lookup(value: string) {
    const d = onlyCepDigits(value);
    if (d.length !== 8) return;
    setBusy(true);
    setStatus(null);
    try {
      const r = await fetch(`/api/cep?cep=${d}`).then((x) => x.json());
      if (!r.ok) {
        setStatus({ tone: "warn", text: r.error ?? t("Não encontramos este CEP. Preencha o endereço à mão.", "CEP not found. Fill in the address by hand.") });
        return;
      }
      if (r.uf !== "RJ") {
        setStatus({ tone: "warn", text: t(`Este CEP é de ${r.city} - ${r.uf}. Por enquanto a Planfest aceita fornecedores do estado do Rio de Janeiro.`, `This CEP is in ${r.city} - ${r.uf}. For now Planfest accepts vendors in the state of Rio de Janeiro.`) });
        return;
      }
      if (r.street) setStreet(r.street);
      setPlace((p) => ({ city: r.city, neighborhood: r.neighborhood || p.neighborhood, key: p.key + 1 }));
      setStatus({ tone: "ok", text: t(`Endereço encontrado: ${[r.street, r.neighborhood, r.city].filter(Boolean).join(", ")}. Confira e informe o número.`, `Address found: ${[r.street, r.neighborhood, r.city].filter(Boolean).join(", ")}. Check it and add the number.`) });
    } catch {
      setStatus({ tone: "warn", text: t("Não foi possível consultar o CEP agora. Preencha o endereço à mão.", "Could not look up the CEP now. Fill in the address by hand.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Field
        label={t("CEP da sua base", "Your base postal code (CEP)")}
        htmlFor="cep"
        error={errors.cep}
        hint={t("Preenchemos rua, bairro e município pelo CEP. Rua e número não aparecem no catálogo.", "We fill in street, neighborhood and city from the CEP. Street and number are not shown in the catalog.")}
      >
        <div className="relative">
          <Input
            id="cep"
            name="cep"
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="00000-000"
            required
            value={cep}
            onChange={(e) => {
              const v = formatCep(e.target.value);
              setCep(v);
              if (onlyCepDigits(v).length === 8 && onlyCepDigits(v) !== onlyCepDigits(cep)) lookup(v);
            }}
            onBlur={(e) => lookup(e.target.value)}
            className="pr-10"
          />
          <Search className={`pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 ${busy ? "animate-pulse text-pitanga" : "text-ink-soft"}`} aria-hidden />
        </div>
        {status && (
          <p role="status" className={`text-xs font-medium ${status.tone === "ok" ? "text-folha" : "text-[#8a5a00]"}`}>{status.text}</p>
        )}
      </Field>
      <Field label={t("Rua (logradouro)", "Street")} htmlFor="addr" error={errors.addressLine}>
        <Input id="addr" name="addressLine" autoComplete="address-line1" required maxLength={120} value={street} onChange={(e) => setStreet(e.target.value)} />
      </Field>
      <div className="grid grid-cols-[120px_1fr] gap-3">
        <Field label={t("Número", "Number")} htmlFor="addrn" error={errors.addressNumber}>
          <Input id="addrn" name="addressNumber" required maxLength={12} defaultValue={defaults.addressNumber ?? ""} placeholder="S/N" />
        </Field>
        <Field label={t("Complemento (opcional)", "Unit (optional)")} htmlFor="addrc">
          <Input id="addrc" name="addressComplement" autoComplete="address-line2" maxLength={60} defaultValue={defaults.addressComplement ?? ""} />
        </Field>
      </div>
      <div className="hidden sm:block" aria-hidden />
      <LocationFields key={place.key} defaultCity={place.city} defaultNeighborhood={place.neighborhood} errors={{ city: errors.city, neighborhood: errors.neighborhood }} />
    </>
  );
}

/**
 * Cidades atendidas (municípios do RJ). Busca + atalhos "Região Metropolitana" e "Estado inteiro".
 * Envia `coverage` = código IBGE de cada município marcado.
 */
export function CoverageFields({
  municipalities,
  metro,
  defaults = [],
  error,
}: {
  municipalities: { ibge: string; name: string }[];
  metro: string[];
  defaults?: string[];
  error?: string;
}) {
  const { t } = useLang();
  const [picked, setPicked] = useState<string[]>(defaults);
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(municipalities.map((m) => [m.ibge, m])), [municipalities]);
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const found = q.trim().length >= 2 ? municipalities.filter((m) => norm(m.name).includes(norm(q.trim()))).slice(0, 8) : [];
  const metroIds = municipalities.filter((m) => metro.includes(m.name)).map((m) => m.ibge);
  const add = (ids: string[]) => setPicked((cur) => [...new Set([...cur, ...ids])]);
  const remove = (id: string) => setPicked((cur) => cur.filter((x) => x !== id));
  const sorted = [...picked].sort((a, b) => (byId.get(a)?.name ?? "").localeCompare(byId.get(b)?.name ?? "", "pt-BR"));

  return (
    <fieldset className="sm:col-span-2" aria-describedby="cov-hint">
      <legend className="text-sm font-semibold">{t("Cidades que você atende", "Cities you serve")}</legend>
      <p id="cov-hint" className="text-xs text-ink-soft">
        {t("A busca e a assistente de IA só indicam você para festas nessas cidades. Marque pelo menos uma.", "Search and the AI assistant only suggest you for parties in these cities. Pick at least one.")}
      </p>
      {error && <p className="text-xs font-medium text-pitanga-dark">{error}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => add(metroIds)} className="inline-flex min-h-10 items-center rounded-full border border-line px-3 text-sm font-semibold hover:border-ink md:min-h-8">
          + {t("Região Metropolitana do Rio", "Rio Metropolitan Region")} ({metroIds.length})
        </button>
        <button type="button" onClick={() => add(municipalities.map((m) => m.ibge))} className="inline-flex min-h-10 items-center rounded-full border border-line px-3 text-sm font-semibold hover:border-ink md:min-h-8">
          + {t("Estado inteiro", "Whole state")} ({municipalities.length})
        </button>
        {picked.length > 0 && (
          <button type="button" onClick={() => setPicked([])} className="inline-flex min-h-10 items-center rounded-full px-3 text-sm font-semibold text-ink-soft hover:text-pitanga md:min-h-8">
            {t("Limpar", "Clear")}
          </button>
        )}
      </div>
      <div className="relative mt-3 max-w-md">
        <label htmlFor="cov-q" className="sr-only">{t("Buscar cidade", "Search city")}</label>
        <Input id="cov-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Buscar cidade, ex.: Maricá", "Search a city, e.g. Maricá")} autoComplete="off"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (found[0]) { add([found[0].ibge]); setQ(""); } } }} />
        {found.length > 0 && (
          <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-line bg-white shadow-lg" role="listbox" aria-label={t("Cidades encontradas", "Cities found")}>
            {found.map((m) => (
              <li key={m.ibge}>
                <button type="button" role="option" aria-selected={picked.includes(m.ibge)} onClick={() => { add([m.ibge]); setQ(""); }} className="flex min-h-11 w-full items-center justify-between px-3 text-left text-sm hover:bg-surface">
                  {m.name}
                  {picked.includes(m.ibge) && <Check className="size-4 text-folha" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="mt-3 text-sm font-semibold" aria-live="polite">
        {picked.length === 0 ? t("Nenhuma cidade marcada", "No city selected") : t(`${picked.length} ${picked.length === 1 ? "cidade marcada" : "cidades marcadas"}`, `${picked.length} ${picked.length === 1 ? "city" : "cities"} selected`)}
      </p>
      <ul className="mt-2 flex max-h-48 flex-wrap gap-2 overflow-y-auto">
        {sorted.map((id) => (
          <li key={id}>
            <input type="hidden" name="coverage" value={id} />
            <span className="inline-flex min-h-9 items-center gap-1 rounded-full bg-surface pl-3 pr-1 text-sm">
              {byId.get(id)?.name}
              <button type="button" onClick={() => remove(id)} className="grid size-8 place-items-center rounded-full hover:bg-white" aria-label={t(`Remover ${byId.get(id)?.name}`, `Remove ${byId.get(id)?.name}`)}>
                <X className="size-3.5" aria-hidden />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
