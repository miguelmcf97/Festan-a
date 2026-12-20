import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { CalendarHeart, ChevronRight } from "lucide-react";
import { BackLink } from "@/components/mobile-ui";
import { StatefulForm } from "@/components/stateful-form";
import { Flash } from "@/components/status";
import { Badge, Button, Field, Input, Panel, Select } from "@/components/ui";
import { formatBRL, formatDate } from "@/lib/format";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { events } from "@/server/db/schema";
import { getT } from "@/server/i18n";
import { mySites } from "@/server/services/event-sites";
import { createSiteAction } from "./actions";
import { TEMPLATE_KEYS, TEMPLATES } from "@/lib/site-templates";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Páginas de evento", "Event pages") };
}

export default async function SitesPage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string; evento?: string }> }) {
  const user = await requireUser(["CONSUMER"], "/painel/paginas");
  const sp = await searchParams;
  const { lang, t } = await getT();
  const [sites, evs] = await Promise.all([
    mySites(user.id),
    db.query.events.findMany({ where: eq(events.ownerId, user.id), orderBy: desc(events.updatedAt), columns: { id: true, title: true, date: true }, limit: 30 }),
  ]);

  return (
    <div className="mx-auto max-w-4xl px-4 pt-5 md:pt-8">
      <div className="hidden md:block"><BackLink href="/painel">{t("Minhas festas", "My parties")}</BackLink></div>
      <h1 className="text-[1.75rem] font-bold md:mt-2 md:text-4xl">{t("Páginas de evento", "Event pages")}</h1>
      <p className="mb-5 max-w-2xl text-ink-soft">
        {t(
          "Crie a página da sua festa com um modelo feito para o tipo de evento, fotos, vídeos e história. Envie um único link: cada convidado informa nome e acompanhantes, você aprova, e os presentes chegam por Pix com comprovante.",
          "Create your party page with a template made for the event type, photos, videos and story. Send a single link: each guest enters their name and plus-ones, you approve, and gifts arrive by Pix with a receipt.",
        )}
      </p>
      <Flash ok={sp.ok} erro={sp.erro} />

      {sites.length > 0 && (
        <ul className="mb-8 space-y-3">
          {sites.map((s) => (
            <li key={s.id}>
              <Link href={`/painel/paginas/${s.id}`} className="flex items-center gap-4 rounded-2xl border border-line p-4 hover:border-ink">
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-pitanga-soft text-pitanga"><CalendarHeart className="size-6" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{s.title}</span>
                    <Badge tone={s.status === "PUBLISHED" ? "green" : "neutral"}>{s.status === "PUBLISHED" ? t("Publicada", "Published") : t("Rascunho", "Draft")}</Badge>
                  </span>
                  <span className="block text-sm text-ink-soft">
                    {formatDate(s.date, lang)} · {t(`${s.stats.people} pessoas confirmadas`, `${s.stats.people} people confirmed`)}
                    {s.stats.awaiting > 0 && ` · ${t(`${s.stats.awaiting} para aprovar`, `${s.stats.awaiting} to approve`)}`}
                    {s.stats.received > 0 && ` · ${formatBRL(s.stats.received)} ${t("em presentes", "in gifts")}`}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Panel>
        <h2 className="text-xl font-bold">{sites.length ? t("Criar outra página", "Create another page") : t("Criar a página da sua festa", "Create your party page")}</h2>
        <StatefulForm action={createSiteAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label={t("Nome da página", "Page name")} htmlFor="st" hint={t("Ex.: Aniversário de 6 anos da Lara", "E.g. Lara's 6th birthday")}>
            <Input id="st" name="title" required minLength={3} maxLength={80} />
          </Field>
          {evs.length > 0 && (
            <Field label={t("Começar de uma festa planejada (opcional)", "Start from a planned party (optional)")} htmlFor="se" hint={t("Data e local vêm do planejamento.", "Date and venue come from the plan.")}>
              <Select id="se" name="eventId" defaultValue={sp.evento ?? ""}>
                <option value="">{t("Não, começar do zero", "No, start from scratch")}</option>
                {evs.map((e) => <option key={e.id} value={e.id}>{e.title}{e.date ? ` · ${formatDate(e.date, lang)}` : ""}</option>)}
              </Select>
            </Field>
          )}
          <Field label={t("Tipo de festa", "Party type")} htmlFor="sm" hint={t("Define o modelo da página. Dá para trocar depois.", "Sets the page template. You can change it later.")}>
            <Select id="sm" name="template" defaultValue="">
              <option value="">{evs.length ? t("Igual à festa planejada (ou clássico)", "Same as the planned party (or classic)") : t("Clássico", "Classic")}</option>
              {TEMPLATE_KEYS.filter((k) => k !== "classico").map((k) => <option key={k} value={k}>{t(TEMPLATES[k].pt, TEMPLATES[k].en)}</option>)}
            </Select>
          </Field>
          <div className="sm:col-span-2"><Button type="submit">{t("Criar página", "Create page")}</Button></div>
        </StatefulForm>
      </Panel>
    </div>
  );
}
