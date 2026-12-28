import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { CalendarDays, FileText } from "lucide-react";
import { MediaUploader } from "@/components/media-uploader";
import { StatefulForm } from "@/components/stateful-form";
import { AddressFields, CoverageFields } from "@/components/provider-address";
import { METRO_RJ, providerMunicipalities } from "@/server/services/br-cities";
import { coverageOf, MISSING_LABEL, providerMissing, REQUIRED_KEYS } from "@/server/services/provider-profile";
import { locationToInputs } from "@/server/services/locations";
import { Flash } from "@/components/status";
import { Alert, Button, Field, Input, LinkButton, Panel, Select, Textarea } from "@/components/ui";
import { formatRange } from "@/lib/format";
import { categoryName, groupName } from "@/lib/i18n";
import { requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { providerMedia, services } from "@/server/db/schema";
import { getT } from "@/server/i18n";
import { mediaUrl } from "@/server/services/media";
import { MAX_PROVIDER_CATEGORIES, MAX_PROVIDER_PHOTOS, myProvider } from "@/server/services/providers";
import { listActiveCategories } from "@/server/services/search";
import { addServiceAction, removeMediaAction, removeServiceAction, updateProfileAction } from "../actions";
import { BackLink } from "@/components/mobile-ui";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("Perfil e serviços", "Profile and services") };
}

export default async function ProviderProfile({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string; completar?: string }> }) {
  const user = await requireUser(["PROVIDER"], "/fornecedor/perfil");
  const p = await myProvider(user.id);
  if (!p) return null;
  const { lang, t } = await getT();
  const locIn = locationToInputs(p.location);
  const [cats, svcs, media, coverage, missing] = await Promise.all([
    listActiveCategories(),
    db.query.services.findMany({ where: and(eq(services.providerId, p.id), eq(services.active, true)), with: { category: true } }),
    // sem os bytes: só o necessário para listar
    db
      .select({ id: providerMedia.id, kind: providerMedia.kind, fileName: providerMedia.fileName, size: providerMedia.size, contentType: providerMedia.contentType })
      .from(providerMedia)
      .where(eq(providerMedia.providerId, p.id))
      .orderBy(asc(providerMedia.sortOrder)),
    coverageOf(p.id),
    providerMissing(p),
  ]);
  const requiredMissing = missing.filter((k) => REQUIRED_KEYS.includes(k));
  const sp = await searchParams;
  const mine = p.categories.map((c) => c.category);
  const mineIds = new Set(mine.map((c) => c.id));
  const photos = media.filter((m) => m.kind === "PHOTO");
  const docs = media.filter((m) => m.kind === "DOCUMENT");
  const groups = [...new Set(cats.map((c) => c.group))];
  const reais = (c: number | null) => (c != null ? String(c / 100) : "");

  return (
    <div className="mx-auto max-w-4xl px-4 pt-5 md:pt-8">
      <div className="hidden md:block"><BackLink href="/fornecedor">{t("Painel", "Dashboard")}</BackLink></div>
      <h1 className="text-[1.75rem] font-bold md:mt-2 md:text-3xl">{t("Perfil e serviços", "Profile and services")}</h1>
      <p className="mb-4 text-ink-soft max-md:text-[0.95rem] md:mb-6">{t("Quanto mais completo e atualizado, mais vezes você aparece nas recomendações da IA.", "The more complete and up to date, the more often the AI recommends you.")}</p>
      <Flash ok={sp.ok} erro={sp.erro} />
      {requiredMissing.length > 0 && (
        <div className="mb-5" id="completar">
          <Alert tone="warn">
            <strong>{t("Complete seu cadastro para continuar.", "Complete your profile to continue.")}</strong>{" "}
            {t("Agora a Planfest pede o endereço da sua base com CEP e as cidades que você atende. Falta:", "Planfest now asks for your base address with CEP and the cities you serve. Missing:")}{" "}
            {requiredMissing.map((k) => t(...MISSING_LABEL[k])).join(t(" e ", " and "))}.{" "}
            {t("Seu perfil continua no catálogo enquanto isso.", "Your profile stays in the catalog meanwhile.")}
          </Alert>
        </div>
      )}

      {/* Celular: atalhos para cada seção do formulário longo */}
      <nav className="sticky top-[var(--header-h)] z-20 -mx-4 mb-4 bg-white/95 px-4 py-2 backdrop-blur md:hidden" aria-label={t("Seções do perfil", "Profile sections")}>
        <ul className="no-scrollbar flex gap-2 overflow-x-auto">
          {[
            ["#dados", t("Dados", "Details")],
            ["#fotos", t(`Fotos (${photos.length})`, `Photos (${photos.length})`)],
            ["#servicos", t(`Serviços (${svcs.length})`, `Services (${svcs.length})`)],
            ["#documento", t("Selo verificado", "Verified badge")],
          ].map(([href, label]) => (
            <li key={href} className="shrink-0"><a href={href} className="inline-flex h-10 items-center rounded-full bg-surface px-4 text-sm font-semibold">{label}</a></li>
          ))}
        </ul>
      </nav>

      <Link href="/fornecedor/agenda" className="mb-6 hidden items-center md:flex gap-4 rounded-2xl border border-line p-4 hover:border-ink">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pitanga-soft text-pitanga"><CalendarDays className="size-5" aria-hidden /></span>
        <span className="flex-1">
          <span className="block font-bold">{t("Agenda", "Calendar")}</span>
          <span className="block text-sm text-ink-soft">{t("Veja datas livres, bloqueadas e fechadas e bloqueie dias com um toque.", "See open, blocked and booked dates and block days with one tap.")}</span>
        </span>
      </Link>

      <Panel id="dados" className="scroll-mt-[calc(var(--header-h)+4rem)]">
        <h2 className="text-xl font-bold">{t("Dados da empresa", "Business details")}</h2>
        {/* KeepForm: se o servidor recusar (ex.: cidade não encontrada), o que foi digitado continua no formulário */}
        <StatefulForm action={updateProfileAction} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label={t("Nome fantasia", "Business name")} htmlFor="tn"><Input id="tn" name="tradeName" defaultValue={p.tradeName} required /></Field>
          <Field label={t("Frase curta", "Short tagline")} htmlFor="sp"><Input id="sp" name="shortPitch" defaultValue={p.shortPitch ?? ""} maxLength={120} /></Field>
          <div className="sm:col-span-2"><Field label={t("Descrição", "Description")} htmlFor="ds"><Textarea id="ds" name="description" defaultValue={p.description} required rows={5} /></Field></div>
          <Field label={t("Telefone", "Phone")} htmlFor="ph"><Input id="ph" name="phone" defaultValue={p.phone} required /></Field>
          <Field label={t("E-mail comercial", "Business email")} htmlFor="em"><Input id="em" name="email" type="email" defaultValue={p.email} required /></Field>
          <div className="sm:col-span-2 border-t border-line pt-4"><h3 className="font-bold">{t("Endereço da sua base", "Your base address")}</h3><p className="text-xs text-ink-soft">{t("Rua, número e CEP ficam só com você e a equipe Planfest. No catálogo aparecem bairro e município.", "Street, number and CEP are seen only by you and the Planfest team. The catalog shows neighborhood and city.")}</p></div>
          <AddressFields defaults={{ cep: p.cep, addressLine: p.addressLine, addressNumber: p.addressNumber, addressComplement: p.addressComplement, city: locIn.city, neighborhood: locIn.neighborhood }} />
          <CoverageFields municipalities={providerMunicipalities().map((m) => ({ ibge: m.ibge, name: m.name }))} metro={METRO_RJ} defaults={coverage.map((c) => c.ibgeCode)} />
          <div className="sm:col-span-2 border-t border-line pt-4"><h3 className="font-bold">{t("Capacidade e preços", "Capacity and prices")}</h3></div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("Mín. convidados", "Min. guests")} htmlFor="mg"><Input id="mg" name="minGuests" type="number" min={0} defaultValue={p.minGuests ?? ""} /></Field>
            <Field label={t("Máx. convidados", "Max. guests")} htmlFor="xg"><Input id="xg" name="maxGuests" type="number" min={0} defaultValue={p.maxGuests ?? ""} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("Preço a partir de (R$)", "Price from (R$)")} htmlFor="pm"><Input id="pm" name="priceMin" inputMode="decimal" defaultValue={reais(p.priceMin)} /></Field>
            <Field label={t("Até (R$)", "Up to (R$)")} htmlFor="px"><Input id="px" name="priceMax" inputMode="decimal" defaultValue={reais(p.priceMax)} /></Field>
          </div>
          <Field label={t("Observação de preço", "Price note")} htmlFor="pn" hint={t("Ex.: pacote 4h, por pessoa…", "E.g. 4-hour package, per person…")}><Input id="pn" name="priceNote" defaultValue={p.priceNote ?? ""} /></Field>
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-semibold">{t("Categorias do seu serviço", "Your service categories")}</legend>
            <p className="text-xs text-ink-soft">
              {t(
                `Marque de 1 a ${MAX_PROVIDER_CATEGORIES} categorias. Se desmarcar uma, os serviços dela saem do ar.`,
                `Tick 1 to ${MAX_PROVIDER_CATEGORIES} categories. If you untick one, its services are taken down.`,
              )}
            </p>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              {groups.map((g) => (
                <div key={g}>
                  <p className="text-xs font-semibold text-ink-soft">{groupName(g, lang)}</p>
                  {cats.filter((c) => c.group === g).map((c) => (
                    <label key={c.id} className="mt-1 flex min-h-10 items-center gap-2.5 text-[0.95rem] md:min-h-0 md:gap-2 md:text-sm">
                      <input type="checkbox" name="categoryId" value={c.id} defaultChecked={mineIds.has(c.id)} className="size-5 accent-pitanga md:size-auto" />
                      {categoryName(c, lang)}
                    </label>
                  ))}
                </div>
              ))}
            </div>
          </fieldset>
          {/* Celular: o botão salvar acompanha a rolagem enquanto o formulário está na tela */}
          <div className="sm:col-span-2 max-md:sticky max-md:bottom-[var(--tabbar-h)] max-md:z-10 max-md:-mx-4 max-md:-mb-4 max-md:rounded-b-2xl max-md:border-t max-md:border-line max-md:bg-white/95 max-md:px-4 max-md:py-3 max-md:backdrop-blur">
            <Button className="max-md:w-full">{t("Salvar perfil", "Save profile")}</Button>
          </div>
        </StatefulForm>
      </Panel>

      <Panel id="fotos" className="mt-6 scroll-mt-[calc(var(--header-h)+4rem)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">{t("Fotos", "Photos")}</h2>
            <p className="text-sm text-ink-soft">{t(`Até ${MAX_PROVIDER_PHOTOS} fotos do seu trabalho. A primeira vira a capa do card no catálogo.`, `Up to ${MAX_PROVIDER_PHOTOS} photos of your work. The first one becomes the cover of your catalog card.`)}</p>
          </div>
          <MediaUploader kind="PHOTO" disabled={photos.length >= MAX_PROVIDER_PHOTOS} label={t("Enviar fotos", "Upload photos")} hint={t(`${photos.length} de ${MAX_PROVIDER_PHOTOS} · JPG, PNG ou WebP`, `${photos.length} of ${MAX_PROVIDER_PHOTOS} · JPG, PNG or WebP`)} />
        </div>
        {photos.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-line p-4 text-sm text-ink-soft">{t("Nenhuma foto ainda. Perfis com fotos recebem mais pedidos.", "No photos yet. Profiles with photos get more requests.")}</p>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {photos.map((m, i) => (
              <li key={m.id} className="overflow-hidden rounded-xl border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mediaUrl(m.id)} alt={t(`Foto ${i + 1} de ${p.tradeName}`, `Photo ${i + 1} of ${p.tradeName}`)} className="aspect-[4/3] w-full object-cover" />
                <div className="flex items-center justify-between gap-2 px-2 py-1.5 text-xs">
                  <span className="text-ink-soft">{i === 0 ? t("Capa", "Cover") : `#${i + 1}`}</span>
                  <form action={removeMediaAction}><input type="hidden" name="mediaId" value={m.id} /><button className="min-h-9 px-1 font-semibold text-ink-soft hover:text-pitanga">{t("Remover", "Remove")}</button></form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel id="documento" className="mt-6 scroll-mt-[calc(var(--header-h)+4rem)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">{t("Documento para o selo de verificado", "Document for the verified badge")}</h2>
            <p className="text-sm text-ink-soft">
              {t(
                "Envie o cartão CNPJ ou um documento com foto do responsável. Só a equipe Planfest vê este arquivo; ele nunca aparece no perfil público.",
                "Upload your CNPJ card or an ID with a photo of the person in charge. Only the Planfest team sees this file; it never appears on your public profile.",
              )}
            </p>
          </div>
          <MediaUploader kind="DOCUMENT" disabled={docs.length >= 3} label={t("Enviar documento", "Upload document")} hint={t("PDF, JPG ou PNG, até 5 MB", "PDF, JPG or PNG, up to 5 MB")} />
        </div>
        {docs.length > 0 && (
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
            {docs.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <a href={mediaUrl(m.id)} target="_blank" rel="noopener" className="inline-flex items-center gap-2 font-medium hover:underline"><FileText className="size-4" aria-hidden />{m.fileName ?? t("Documento", "Document")}</a>
                <form action={removeMediaAction}><input type="hidden" name="mediaId" value={m.id} /><button className="text-xs font-semibold text-ink-soft hover:text-pitanga">{t("Remover", "Remove")}</button></form>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-ink-soft">{p.verification === "VERIFIED" ? t("Seu perfil já tem o selo de verificado.", "Your profile already has the verified badge.") : t("A equipe confere o documento e o contato antes de conceder o selo.", "The team checks the document and contact details before granting the badge.")}</p>
      </Panel>

      <Panel id="servicos" className="mt-6 scroll-mt-[calc(var(--header-h)+4rem)]">
        <h2 className="text-xl font-bold">{t("Serviços e produtos", "Services and products")}</h2>
        {mine.length ? (
          <p className="text-sm text-ink-soft">{t("Suas categorias:", "Your categories:")} <strong className="text-ink">{mine.map((c) => categoryName(c, lang)).join(", ")}</strong></p>
        ) : (
          <div className="mt-2"><Alert tone="warn">{t("Escolha a categoria do seu serviço no perfil antes de cadastrar serviços.", "Choose your service category in the profile before adding services.")}</Alert></div>
        )}
        <ul className="mt-3 divide-y divide-line">
          {svcs.length === 0 && <li className="py-2 text-sm text-ink-soft">{t("Nenhum serviço cadastrado ainda.", "No services yet.")}</li>}
          {svcs.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="font-semibold">{s.name}</p>
                <p className="text-sm text-ink-soft">{categoryName(s.category, lang)} · {s.priceType === "ON_REQUEST" ? t("sob consulta", "on request") : formatRange(s.priceMin, s.priceMax, lang)}</p>
              </div>
              <form action={removeServiceAction}><input type="hidden" name="serviceId" value={s.id} /><Button size="sm" variant="ghost">{t("Remover", "Remove")}</Button></form>
            </li>
          ))}
        </ul>
        {mine.length > 0 && (
          <form action={addServiceAction} className="mt-4 grid gap-3 rounded-xl bg-surface p-4 sm:grid-cols-2">
            {mine.length > 1 && (
              <div className="sm:col-span-2">
                <Field label={t("Categoria", "Category")} htmlFor="scat">
                  <Select id="scat" name="categoryId" required defaultValue="">
                    <option value="" disabled>{t("Escolha…", "Choose…")}</option>
                    {mine.map((c) => <option key={c.id} value={c.id}>{categoryName(c, lang)}</option>)}
                  </Select>
                </Field>
              </div>
            )}
            <Field label={t("Nome", "Name")} htmlFor="sn"><Input id="sn" name="name" required placeholder={t("Ex.: Pacote festa infantil 4h", "E.g. 4-hour kids' party package")} /></Field>
            <Field label={t("Tipo", "Type")} htmlFor="sk"><Select id="sk" name="kind"><option value="SERVICE">{t("Serviço", "Service")}</option><option value="PRODUCT">{t("Produto", "Product")}</option></Select></Field>
            <Field label={t("Preço", "Price")} htmlFor="st">
              <Select id="st" name="priceType">
                <option value="FROM">{t("A partir de", "Starting at")}</option>
                <option value="FIXED">{t("Valor fixo", "Fixed price")}</option>
                <option value="PER_PERSON">{t("Por pessoa", "Per person")}</option>
                <option value="ON_REQUEST">{t("Sob consulta", "On request")}</option>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("Valor mín. (R$)", "Min. price (R$)")} htmlFor="smin"><Input id="smin" name="priceMin" inputMode="decimal" /></Field>
              <Field label={t("Valor máx. (R$)", "Max. price (R$)")} htmlFor="smax"><Input id="smax" name="priceMax" inputMode="decimal" /></Field>
            </div>
            <div className="sm:col-span-2"><Field label={t("Descrição", "Description")} htmlFor="sd"><Input id="sd" name="description" /></Field></div>
            <div className="sm:col-span-2"><Button size="sm" variant="dark" className="max-md:w-full">{t("Adicionar serviço", "Add service")}</Button></div>
          </form>
        )}
      </Panel>

      <div className="mt-6 flex justify-end">
        <LinkButton href={`/fornecedores/${p.slug}`} variant="outline" size="sm">{t("Ver perfil público", "View public profile")}</LinkButton>
      </div>
    </div>
  );
}
