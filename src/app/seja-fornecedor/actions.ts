"use server";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/app/auth-actions";
import { isValidCNPJ, isValidCPF, onlyDigits } from "@/lib/br-docs";
import { reaisToCents, slugify } from "@/lib/format";
import { audit, clientIp, createSession, getCurrentUser, hashPassword } from "@/server/auth";
import { db } from "@/server/db";
import { providerCategories, providers, users } from "@/server/db/schema";
import { notify } from "@/server/services/quotes";
import { getActiveCategories } from "@/server/services/catalog-cache";
import { getT } from "@/server/i18n";
import { resolveProviderLocation } from "@/server/services/locations";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import { emailEnabled } from "@/server/email";
import { TERMS_VERSION } from "@/lib/legal";
import { sendVerificationCode } from "@/server/services/email-tokens";
import { ADDRESS_ERRORS_EN, parseAddress, parseCoverage, saveCoverage } from "@/server/services/provider-profile";

const schema = z
  .object({
    responsibleName: z.string().trim().min(2, "Informe o nome do responsável").max(80),
    email: z.string().trim().toLowerCase().email("E-mail inválido"),
    password: z.string().min(8, "Senha com pelo menos 8 caracteres").max(128).optional(),
    phone: z.string().trim().min(10, "Telefone com DDD").max(20),
    tradeName: z.string().trim().min(2, "Informe o nome da empresa").max(80),
    docType: z.enum(["CPF", "CNPJ"]),
    document: z.string().trim(),
    description: z.string().trim().min(30, "Conte um pouco mais sobre seu trabalho (mín. 30 caracteres)").max(3000),
    priceMin: z.string().optional(),
    maxGuests: z.coerce.number().int().min(0).max(5000).optional(),
    consent: z.literal("on", { message: "É preciso ter 18 anos ou mais e aceitar os termos de uso" }),
  })
  .refine((d) => (d.docType === "CPF" ? isValidCPF(d.document) : isValidCNPJ(d.document)), { path: ["document"], message: "Documento inválido" });

const EN_ERRORS: Record<string, string> = {
  "Informe o nome do responsável": "Enter the contact person's name",
  "E-mail inválido": "Invalid email",
  "Senha com pelo menos 8 caracteres": "Password must have at least 8 characters",
  "Telefone com DDD": "Phone number with area code",
  "Informe o nome da empresa": "Enter the business name",
  "Conte um pouco mais sobre seu trabalho (mín. 30 caracteres)": "Tell us a bit more about your work (min. 30 characters)",
  "É preciso ter 18 anos ou mais e aceitar os termos de uso": "You must be 18 or older and accept the terms of use",
  "Documento inválido": "Invalid document number",
};

/** ok + next: conta criada; o navegador envia as fotos escolhidas e depois abre `next`. */
export type ProviderSignupState = (NonNullable<FormState> & { next?: string }) | undefined;

export async function providerSignupAction(_: ProviderSignupState, fd: FormData): Promise<ProviderSignupState> {
  const current = await getCurrentUser();
  const { t } = await getT();
  const raw = Object.fromEntries([...fd.entries()].filter(([k, v]) => v !== "" && k !== "categoryId" && k !== "coverage"));
  const parsed = schema.safeParse(raw);
  // No cadastro escolhe-se a categoria principal; no perfil é possível atuar em até 3 (MAX_PROVIDER_CATEGORIES)
  const picked = fd.getAll("categoryId").map(String).filter(Boolean);
  const category = picked.length === 1 ? (await getActiveCategories()).find((c) => c.id === picked[0]) : undefined;
  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= t(i.message, EN_ERRORS[i.message] ?? "Check this field");
  if (!category) fieldErrors.categories = t("Escolha a categoria do seu serviço", "Choose your service category");
  // Endereço com CEP e cidades atendidas são obrigatórios (desde 19/12/2026)
  const addr = parseAddress(fd);
  if (!addr.ok) for (const [k, m] of Object.entries(addr.errors)) fieldErrors[k] ??= t(m, ADDRESS_ERRORS_EN[m] ?? "Check this field");
  const coverage = parseCoverage(fd);
  if (!coverage.length) fieldErrors.coverage = t("Escolha pelo menos uma cidade que você atende", "Choose at least one city you serve");
  if (!current && !raw.password) fieldErrors.password ??= t("Crie uma senha", "Create a password");
  // Bairro e cidade livres (qualquer lugar do Brasil); a cidade é conferida na base do IBGE
  const loc = Object.keys(fieldErrors).length ? null : await resolveProviderLocation({ neighborhood: String(fd.get("neighborhood") ?? ""), city: String(fd.get("city") ?? "") });
  if (!fd.get("city")) fieldErrors.city ??= t("Informe o município", "Enter the municipality");
  if (!fd.get("neighborhood")) fieldErrors.neighborhood ??= t("Informe o bairro (ex.: Centro)", "Enter the neighborhood (e.g. Centro)");
  if (loc && !loc.ok) fieldErrors[loc.field] = t(...loc.error);
  if (Object.keys(fieldErrors).length || !parsed.success || !category || !loc?.ok || !addr.ok) return { fieldErrors };
  const d = parsed.data;

  const rl = await rateLimit(`provsignup:${await clientIp()}`, LIMITS.signup.limit, LIMITS.signup.windowMs);
  if (!rl.ok) return { error: t("Muitos cadastros a partir desta conexão. Tente mais tarde.", "Too many sign-ups from this connection. Try again later.") };

  let ownerId: string;
  if (current) {
    if (current.role !== "PROVIDER") return { error: t("Sua conta atual é de cliente. Saia e cadastre a empresa com outro e-mail.", "You are signed in with a customer account. Sign out and register the business with another email.") };
    const has = await db.query.providers.findFirst({ where: eq(providers.ownerId, current.id), columns: { id: true } });
    if (has) redirect("/fornecedor");
    ownerId = current.id;
  } else {
    const exists = await db.query.users.findFirst({ where: eq(users.email, d.email), columns: { id: true } });
    if (exists) return { fieldErrors: { email: t("Já existe uma conta com este e-mail. Entre primeiro.", "An account with this email already exists. Sign in first.") } };
    const [u] = await db.insert(users).values({ name: d.responsibleName, email: d.email, phone: d.phone, passwordHash: await hashPassword(d.password!), role: "PROVIDER", lgpdConsentAt: new Date() }).returning();
    ownerId = u.id;
  }

  let slug = slugify(d.tradeName);
  if (await db.query.providers.findFirst({ where: eq(providers.slug, slug), columns: { id: true } })) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  const [prov] = await db
    .insert(providers)
    .values({
      ownerId, slug, tradeName: d.tradeName, docType: d.docType, document: onlyDigits(d.document), responsibleName: d.responsibleName,
      email: d.email, phone: d.phone, locationId: loc.id,
      cep: addr.data.cep, addressLine: addr.data.addressLine, addressNumber: addr.data.addressNumber, addressComplement: addr.data.addressComplement ?? null,
      description: d.description, priceMin: reaisToCents(d.priceMin), maxGuests: d.maxGuests || null,
      coverTone: ["violet", "emerald", "amber", "teal", "sky", "rose", "orange", "indigo"][Math.floor(Math.random() * 8)],
      status: "PENDING_REVIEW",
    })
    .returning();
  await db.insert(providerCategories).values({ providerId: prov.id, categoryId: category.id });
  await saveCoverage(db, prov.id, coverage);
  await audit(ownerId, "provider.signup", "provider", prov.id, { termsVersion: TERMS_VERSION });
  const admins = await db.query.users.findMany({ where: eq(users.role, "ADMIN"), columns: { id: true } });
  for (const a of admins) await notify(a.id, "PROVIDER_PENDING", "Novo fornecedor aguardando aprovação", d.tradeName, "/admin/fornecedores");

  if (!current) await createSession(ownerId);
  // Conta nova: o código de confirmação vai para o e-mail e o painel só abre depois de digitá-lo
  if (!current && emailEnabled()) {
    await sendVerificationCode(ownerId, (await getT()).lang);
    return { ok: true, next: "/confirmar-email?next=/fornecedor" };
  }
  // Sem redirect aqui: o formulário ainda envia as fotos e o documento escolhidos (rota de upload)
  return { ok: true, next: "/fornecedor" };
}
