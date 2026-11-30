"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { FileText, ImagePlus, X } from "lucide-react";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import { KeepForm } from "@/components/keep-form";
import { LocationFields } from "@/components/location-fields";
import { uploadMedia } from "@/components/media-uploader";
import { providerSignupAction } from "./actions";
import { useLang } from "@/components/i18n-client";
import { categoryName, groupName } from "@/lib/i18n";
import { msg } from "@/lib/messages-en";

const MAX_PHOTOS = 8;

export function ProviderSignupForm({
  categories,
  loggedIn,
}: {
  categories: { id: string; slug: string; name: string; group: string }[];
  loggedIn: boolean;
}) {
  const [state, action, pending] = useActionState(providerSignupAction, undefined);
  const { lang, t } = useLang();
  const router = useRouter();
  // Fotos e documento ficam no navegador até a conta ser criada; depois vão para a rota de upload
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [doc, setDoc] = useState<File | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);

  useEffect(() => {
    if (!state?.ok || !state.next) return;
    const next = state.next;
    (async () => {
      let failed = 0;
      for (const [i, p] of photos.entries()) {
        setUploading(t(`Enviando foto ${i + 1} de ${photos.length}…`, `Uploading photo ${i + 1} of ${photos.length}…`));
        if (await uploadMedia(p.file, "PHOTO")) failed++;
      }
      if (doc) {
        setUploading(t("Enviando documento…", "Uploading document…"));
        if (await uploadMedia(doc, "DOCUMENT")) failed++;
      }
      if (failed) {
        setUploadErr(t(`Cadastro criado, mas ${failed} arquivo(s) não foram enviados. Você pode reenviar em Perfil.`, `Account created, but ${failed} file(s) failed to upload. You can upload them again in Profile.`));
        setTimeout(() => router.push("/fornecedor/perfil"), 2500);
      } else router.push(next);
    })();
    // roda uma vez, quando a conta é criada
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function addPhotos(list: FileList | null) {
    if (!list) return;
    const imgs = [...list].filter((f) => f.type.startsWith("image/"));
    setPhotos((cur) => [...cur, ...imgs.map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, MAX_PHOTOS));
  }
  const busy = pending || Boolean(uploading) || Boolean(state?.ok);
  const fe = Object.fromEntries(Object.entries(state?.fieldErrors ?? {}).map(([k, v]) => [k, msg(v, lang)]));
  const groups = [...new Set(categories.map((c) => c.group))];
  return (
    <KeepForm action={action} className="space-y-8">
      <fieldset className="space-y-4">
        <legend className="font-display text-xl font-bold">{t("Você", "You")}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Nome do responsável", "Contact person")} htmlFor="rn" error={fe.responsibleName}><Input id="rn" name="responsibleName" autoComplete="name" required /></Field>
          <Field label={t("E-mail", "Email")} htmlFor="em" error={fe.email}><Input id="em" name="email" type="email" autoComplete="email" required /></Field>
          {!loggedIn && <Field label={t("Senha de acesso", "Password")} htmlFor="pw" error={fe.password} hint={t("Mínimo de 8 caracteres", "At least 8 characters")}><Input id="pw" name="password" type="password" autoComplete="new-password" minLength={8} /></Field>}
          <Field label={t("Telefone com DDD", "Phone with area code")} htmlFor="ph" error={fe.phone}><Input id="ph" name="phone" type="tel" required /></Field>
          <Field label="WhatsApp" htmlFor="wa"><Input id="wa" name="whatsapp" type="tel" /></Field>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="font-display text-xl font-bold">{t("Sua empresa", "Your business")}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Nome da empresa ou nome profissional", "Business or professional name")} htmlFor="tn" error={fe.tradeName}><Input id="tn" name="tradeName" required /></Field>
          <div className="grid grid-cols-[110px_1fr] gap-3">
            <Field label={t("Tipo", "Type")} htmlFor="dt"><Select id="dt" name="docType"><option value="CNPJ">CNPJ</option><option value="CPF">CPF</option></Select></Field>
            <Field label={t("Número", "Number")} htmlFor="dc" error={fe.document} hint={t("Usado só na verificação, nunca exibido", "Used only for verification, never shown")}><Input id="dc" name="document" inputMode="numeric" required /></Field>
          </div>
          <div className="sm:col-span-2"><Field label={t("Descreva seu trabalho", "Describe your work")} htmlFor="ds" error={fe.description}><Textarea id="ds" name="description" rows={4} required placeholder={t("O que você oferece, para quais tipos de festa, diferenciais, o que está incluso…", "What you offer, for which kinds of party, what sets you apart, what is included…")} /></Field></div>
          <Field label={t("Preço a partir de (R$, opcional)", "Price from (R$, optional)")} htmlFor="pm" hint={t("Ajuda a IA a indicar você para o orçamento certo", "Helps the AI recommend you for the right budget")}><Input id="pm" name="priceMin" inputMode="decimal" /></Field>
          <Field label={t("Atende até quantos convidados? (opcional)", "Up to how many guests? (optional)")} htmlFor="mg"><Input id="mg" name="maxGuests" type="number" min={0} /></Field>
        </div>
        <div>
          <p className="text-sm font-semibold" id="cat-label">{t("Categoria do seu serviço", "Your service category")}</p>
          <p className="text-xs text-ink-soft">{t("Escolha a principal. Depois, no seu perfil, você pode atuar em até 3 categorias.", "Pick your main one. Later, in your profile, you can work in up to 3 categories.")}</p>
          {fe.categories && <p className="text-xs font-medium text-pitanga-dark">{fe.categories}</p>}
          <div className="mt-2 grid gap-4 sm:grid-cols-2" role="radiogroup" aria-labelledby="cat-label">
            {groups.map((g) => (
              <div key={g}>
                <p className="text-xs font-semibold text-ink-soft">{groupName(g, lang)}</p>
                {categories.filter((c) => c.group === g).map((c) => (
                  <label key={c.id} className="mt-1 flex items-center gap-2 text-sm"><input type="radio" name="categoryId" value={c.id} required className="accent-pitanga" />{categoryName(c, lang)}</label>
                ))}
              </div>
            ))}
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="font-display text-xl font-bold">{t("Onde você atende", "Where you work")}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <LocationFields errors={{ city: fe.city, neighborhood: fe.neighborhood }} />
          <Field label={t("Raio de atendimento (km)", "Service radius (km)")} htmlFor="rk"><Input id="rk" name="serviceRadiusKm" type="number" min={1} max={150} defaultValue={25} /></Field>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="font-display text-xl font-bold">{t("Fotos do seu trabalho", "Photos of your work")}</legend>
        <p className="text-sm text-ink-soft">
          {t(`Até ${MAX_PHOTOS} fotos reais (festas que você fez, seu espaço, seus produtos). A primeira vira a capa no catálogo. Você pode trocar depois no perfil.`, `Up to ${MAX_PHOTOS} real photos (parties you did, your venue, your products). The first one becomes your catalog cover. You can change them later in your profile.`)}
        </p>
        <div className="flex flex-wrap gap-3">
          {photos.map((p, i) => (
            <div key={p.url} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={t(`Foto ${i + 1} escolhida`, `Selected photo ${i + 1}`)} className="size-24 rounded-xl border border-line object-cover" />
              {i === 0 && <span className="absolute bottom-1 left-1 rounded-full bg-ink px-2 py-0.5 text-[10px] font-semibold text-white">{t("Capa", "Cover")}</span>}
              <button type="button" onClick={() => setPhotos((cur) => cur.filter((x) => x !== p))} className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-white shadow ring-1 ring-line" aria-label={t(`Remover foto ${i + 1}`, `Remove photo ${i + 1}`)}>
                <X className="size-3.5" />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="grid size-24 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-line text-center text-xs font-semibold text-ink-soft hover:border-ink hover:text-ink">
              <span><ImagePlus className="mx-auto mb-1 size-5" aria-hidden />{t("Adicionar fotos", "Add photos")}</span>
              <input type="file" id="signup-photos" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
            </label>
          )}
        </div>
        <div>
          <p className="text-sm font-semibold">{t("Documento para o selo de verificado (opcional)", "Document for the verified badge (optional)")}</p>
          <p className="text-xs text-ink-soft">{t("Cartão CNPJ ou documento com foto do responsável. Só a equipe Planfest vê.", "CNPJ card or an ID of the person in charge. Only the Planfest team sees it.")}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold hover:border-ink">
              <FileText className="size-4" aria-hidden />{doc ? t("Trocar arquivo", "Change file") : t("Escolher arquivo", "Choose file")}
              <input type="file" id="signup-doc" accept="application/pdf,image/jpeg,image/png" className="sr-only" onChange={(e) => setDoc(e.target.files?.[0] ?? null)} />
            </label>
            {doc && <span className="text-sm">{doc.name} <button type="button" className="ml-1 text-xs font-semibold text-ink-soft hover:text-pitanga" onClick={() => setDoc(null)}>{t("remover", "remove")}</button></span>}
          </div>
        </div>
      </fieldset>

      <label className="flex gap-2.5 text-sm">
        <input type="checkbox" name="consent" className="mt-1 size-4 accent-pitanga" required />
        <span>{t("Li e aceito os", "I have read and accept the")} <Link href="/termos" target="_blank" className="font-semibold underline">{t("termos de uso", "terms of use")}</Link> {t("e a", "and the")} <Link href="/privacidade" target="_blank" className="font-semibold underline">{t("política de privacidade", "privacy policy")}</Link>.</span>
      </label>
      {fe.consent && <p className="text-xs font-medium text-pitanga-dark">{fe.consent}</p>}
      {state?.error && <Alert tone="error">{msg(state.error, lang)}</Alert>}
      {Object.keys(fe).length > 0 && <Alert tone="error">{t("Revise os campos destacados. O que você já preencheu continua aqui.", "Check the highlighted fields. What you already filled in is kept.")}</Alert>}
      {uploadErr && <Alert tone="warn">{uploadErr}</Alert>}
      <Button type="submit" size="lg" disabled={busy}>{uploading ?? (busy ? t("Enviando…", "Sending…") : t("Enviar cadastro para análise", "Submit for review"))}</Button>
    </KeepForm>
  );
}
