"use client";
import Link from "next/link";
import { KeepForm } from "@/components/keep-form";
import { useActionState, useState } from "react";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { eventTypeOptions } from "@/lib/format";
import { weekdayMismatch } from "@/lib/weekday";
import { msg } from "@/lib/messages-en";
import { useLang } from "@/components/i18n-client";
import { directQuoteAction } from "./actions";

export function QuoteForm({
  providerId,
  categories,
  events,
  locations,
}: {
  providerId: string;
  categories: { id: string; name: string }[];
  events: { id: string; title: string; date: string | null }[];
  locations: { id: string; label: string; city: string }[];
}) {
  const [state, action, pending] = useActionState(directQuoteAction, undefined);
  const { lang, t } = useLang();
  const [eventId, setEventId] = useState(events[0]?.id ?? "new");
  const [dateMode, setDateMode] = useState<"day" | "month">("day");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  // Item 15: "sábado" no pedido com uma data que cai em outro dia → alerta antes de enviar
  const chosenDate = eventId === "new" ? (dateMode === "day" ? date : "") : (events.find((e) => e.id === eventId)?.date ?? "");
  const wdWarning = weekdayMismatch(description, chosenDate, lang);
  if (state?.ok)
    return (
      <div className="space-y-3">
        <Alert tone="success">{msg(state.message, lang)}</Alert>
        <Link href="/painel" className="font-semibold text-pitanga">{t("Acompanhar no meu painel", "Track it in my dashboard")}</Link>
      </div>
    );
  return (
    <KeepForm action={action} className="space-y-4">
      <input type="hidden" name="providerId" value={providerId} />
      <Field label={t("Serviço", "Service")} htmlFor="q-cat">
        <Select id="q-cat" name="categoryId" required defaultValue={categories.length === 1 ? categories[0].id : ""}>
          {categories.length > 1 && <option value="">{t("Escolha…", "Choose…")}</option>}
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <Field label={t("Para qual evento?", "For which event?")} htmlFor="q-ev">
        <Select id="q-ev" name="eventId" value={eventId} onChange={(e) => setEventId(e.target.value)}>
          {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
          <option value="new">{t("Um novo evento", "A new event")}</option>
        </Select>
      </Field>
      {eventId === "new" && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <Field label={t("Tipo de evento", "Event type")} htmlFor="q-type">
            <Select id="q-type" name="type" required>
              {eventTypeOptions(lang).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </Field>
          <Field label={t("Convidados", "Guests")} htmlFor="q-g"><Input id="q-g" name="guests" type="number" min={1} max={5000} required /></Field>
          <fieldset className="col-span-2">
            <legend className="text-sm font-semibold">{t("Quando?", "When?")}</legend>
            <input type="hidden" name="dateMode" value={dateMode} />
            <div className="mt-1.5 grid grid-cols-2 gap-2 text-sm sm:flex sm:flex-wrap sm:gap-4">
              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 has-[:checked]:border-ink sm:min-h-0 sm:border-0 sm:px-0"><input type="radio" checked={dateMode === "day"} onChange={() => setDateMode("day")} className="size-4 accent-pitanga" />{t("Já sei o dia", "I know the day")}</label>
              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 has-[:checked]:border-ink sm:min-h-0 sm:border-0 sm:px-0"><input type="radio" checked={dateMode === "month"} onChange={() => setDateMode("month")} className="size-4 accent-pitanga" />{t("Só o mês", "Just the month")}</label>
            </div>
            <div className="mt-2">
              {dateMode === "day" ? (
                <>
                  <label htmlFor="q-d" className="sr-only">{t("Data", "Date")}</label>
                  <Input id="q-d" name="date" type="date" min={today} required value={date} onChange={(e) => setDate(e.target.value)} />
                </>
              ) : (
                <>
                  <label htmlFor="q-m" className="sr-only">{t("Mês aproximado", "Approximate month")}</label>
                  <Input id="q-m" name="month" type="month" min={today.slice(0, 7)} required placeholder={t("AAAA-MM", "YYYY-MM")} pattern="\d{4}-\d{2}" />
                </>
              )}
            </div>
          </fieldset>
          <div className="col-span-2">
            <Field label={t("Bairro ou cidade", "Neighborhood or city")} htmlFor="q-l" hint={t("O fornecedor confere se atende a região.", "The vendor checks whether they serve the area.")}>
              <Select id="q-l" name="locationId" required defaultValue="">
                <option value="" disabled>{t("Escolha o bairro…", "Choose the neighborhood…")}</option>
                {[...new Set(locations.map((l) => l.city))].map((city) => (
                  <optgroup key={city} label={city}>
                    {locations.filter((l) => l.city === city).map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                  </optgroup>
                ))}
              </Select>
            </Field>
          </div>
        </div>
      )}
      <Field label={t("Quanto pretende investir neste serviço? (opcional)", "How much do you plan to spend on this service? (optional)")} htmlFor="q-b"><Input id="q-b" name="budget" inputMode="decimal" enterKeyHint="next" placeholder={t("Ex.: 1.500", "E.g. 1500")} /></Field>
      <Field label={t("O que você precisa", "What you need")} htmlFor="q-desc"><Textarea id="q-desc" name="description" required value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("Ex.: festa infantil tema safari, das 15h às 19h, crianças de 4 a 8 anos…", "E.g. safari-themed kids’ party, 3pm to 7pm, children aged 4 to 8…")} /></Field>
      {wdWarning && <Alert tone="warn">{wdWarning}</Alert>}
      {state?.error && <Alert tone="error">{msg(state.error, lang)}</Alert>}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? t("Enviando…", "Sending…") : t("Enviar solicitação de orçamento", "Send quote request")}</Button>
      <p className="text-xs text-ink-soft">{t("Sem compromisso: o fornecedor responde com uma proposta, e você decide se aceita.", "No commitment: the vendor replies with a proposal and you decide whether to accept.")}</p>
    </KeepForm>
  );
}
