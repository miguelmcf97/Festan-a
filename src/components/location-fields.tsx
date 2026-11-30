"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Field, Input } from "./ui";
import { useLang } from "./i18n-client";

/**
 * Bairro e cidade em texto livre (qualquer lugar do Brasil). A cidade mostra sugestões dos
 * municípios do IBGE enquanto se digita; o bairro sugere os bairros já conhecidos daquela cidade,
 * mas aceita qualquer nome. O servidor confere a cidade e calcula as coordenadas.
 */
export function LocationFields({
  defaultNeighborhood = "",
  defaultCity = "",
  errors = {},
  required = true,
}: {
  defaultNeighborhood?: string;
  defaultCity?: string;
  errors?: { city?: string; neighborhood?: string };
  required?: boolean;
}) {
  const { t } = useLang();
  const uid = useId();
  const [city, setCity] = useState(defaultCity);
  const [cities, setCities] = useState<string[]>([]);
  const [hoods, setHoods] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const q = city.trim();
    if (q.length < 2) {
      setCities([]);
      setHoods([]);
      return;
    }
    const ctrl = new AbortController();
    timer.current = setTimeout(async () => {
      try {
        const [c, b] = await Promise.all([
          fetch(`/api/locais?cidade=${encodeURIComponent(q)}`, { signal: ctrl.signal }).then((r) => r.json()),
          fetch(`/api/locais?bairros=${encodeURIComponent(q)}`, { signal: ctrl.signal }).then((r) => r.json()),
        ]);
        // não sugere de novo a cidade já escolhida exatamente
        setCities(((c.cidades as string[]) ?? []).filter((x) => x !== q));
        setHoods((b.bairros as string[]) ?? []);
      } catch {
        /* sem sugestões: o campo continua livre */
      }
    }, 180);
    return () => ctrl.abort();
  }, [city]);

  return (
    <>
      <Field label={t("Cidade", "City")} htmlFor={`${uid}-c`} error={errors.city} hint={t("Qualquer cidade do Brasil, com o estado. Ex.: Niterói - RJ", "Any city in Brazil, with the state. E.g. Niterói - RJ")}>
        <Input
          id={`${uid}-c`}
          name="city"
          list={`${uid}-cl`}
          autoComplete="address-level2"
          required={required}
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder={t("Comece a digitar…", "Start typing…")}
        />
        <datalist id={`${uid}-cl`}>{cities.map((c) => <option key={c} value={c} />)}</datalist>
      </Field>
      <Field label={t("Bairro", "Neighborhood")} htmlFor={`${uid}-n`} error={errors.neighborhood} hint={t("Digite o bairro onde fica sua base. Ex.: Icaraí", "Type the neighborhood of your base. E.g. Icaraí")}>
        <Input id={`${uid}-n`} name="neighborhood" list={`${uid}-nl`} autoComplete="address-level3" required={required} defaultValue={defaultNeighborhood} maxLength={60} />
        <datalist id={`${uid}-nl`}>{hoods.map((h) => <option key={h} value={h} />)}</datalist>
      </Field>
    </>
  );
}
