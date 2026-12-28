"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { reaisToCents, slugify } from "@/lib/format";
import { audit, requireUser } from "@/server/auth";
import { db } from "@/server/db";
import { categories, complaints, platformSettings, providers, reviews, sessions, users } from "@/server/db/schema";
import { AI_LIMIT_KEY } from "@/server/services/ai-usage";
import { getT } from "@/server/i18n";
import { invalidateCatalogCache } from "@/server/services/catalog-cache";
import { notify, refreshProviderMetrics } from "@/server/services/quotes";
import { purgeDemoData } from "@/server/services/demo-data";
import { explainMailError, sendMailDetailed, testMail } from "@/server/email";
import { LIMITS, rateLimit } from "@/server/security/rate-limit";
import { postAdminThreadMessage } from "@/server/services/admin-messages";
import { BusinessRuleError } from "@/lib/quote-rules";

const s = z.string().min(1);
function done(path: string, msg: string): never {
  revalidatePath(path.split("?")[0]);
  redirect(`${path}${path.includes("?") ? "&" : "?"}ok=${encodeURIComponent(msg)}`);
}
function fail(path: string, msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}erro=${encodeURIComponent(msg)}`);
}

export async function providerDecisionAction(fd: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const id = s.parse(fd.get("providerId"));
  const decision = z.enum(["APPROVE", "REJECT", "SUSPEND", "VERIFY", "UNVERIFY", "REACTIVATE"]).parse(fd.get("decision"));
  const { t } = await getT();
  const tab = z.enum(["aprovar", "verificar", "verificados", "outros"]).catch("aprovar").parse(fd.get("aba"));
  const order = fd.get("ordem") === "recentes" ? "&ordem=recentes" : "";
  const back = `/admin/fornecedores?aba=${tab}${order}`;
  const prov = await db.query.providers.findFirst({ where: eq(providers.id, id) });
  if (!prov) done(back, t("Fornecedor não encontrado", "Vendor not found"));
  if (decision === "VERIFY" && fd.get("conferido") !== "on") {
    revalidatePath("/admin/fornecedores");
    redirect(`${back}&erro=${encodeURIComponent(t("Confirme que conferiu o documento e o contato antes de conceder o selo.", "Confirm you checked the document and contact before granting the badge."))}`);
  }
  const patch: Partial<typeof providers.$inferInsert> = {};
  if (decision === "APPROVE" || decision === "REACTIVATE") patch.status = "APPROVED";
  if (decision === "REJECT") patch.status = "REJECTED";
  if (decision === "SUSPEND") patch.status = "SUSPENDED";
  if (decision === "VERIFY") Object.assign(patch, { verification: "VERIFIED", verifiedAt: new Date() });
  if (decision === "UNVERIFY") Object.assign(patch, { verification: "UNVERIFIED", verifiedAt: null });
  await db.update(providers).set(patch).where(eq(providers.id, id));
  // Reativar o fornecedor também reativa a conta do dono, se ela tiver sido suspensa em Usuários
  if (decision === "REACTIVATE") await db.update(users).set({ status: "ACTIVE" }).where(and(eq(users.id, prov!.ownerId), eq(users.status, "SUSPENDED")));
  await audit(admin.id, `provider.${decision.toLowerCase()}`, "provider", id, decision === "VERIFY" ? { checked: true } : undefined);
  const msgs: Record<string, [string, string]> = {
    APPROVE: ["Cadastro aprovado", "Seu perfil já aparece no catálogo e nas recomendações da IA."],
    REJECT: ["Cadastro não aprovado", "Revise seus dados e fale com o suporte."],
    SUSPEND: ["Perfil suspenso", "Seu perfil foi suspenso. Fale com o suporte."],
    VERIFY: ["Você recebeu o selo de verificado", "Documento e contato conferidos."],
  };
  if (msgs[decision]) await notify(prov!.ownerId, `PROVIDER_${decision}`, msgs[decision][0], msgs[decision][1], "/fornecedor");
  const okMsg: Record<string, [string, string]> = {
    APPROVE: [`${prov!.tradeName} aprovado.`, `${prov!.tradeName} approved.`],
    REJECT: [`${prov!.tradeName} não aprovado.`, `${prov!.tradeName} rejected.`],
    SUSPEND: [`${prov!.tradeName} suspenso.`, `${prov!.tradeName} suspended.`],
    VERIFY: [`${prov!.tradeName} recebeu o selo de verificado.`, `${prov!.tradeName} received the verified badge.`],
    UNVERIFY: [`Selo de verificado removido de ${prov!.tradeName}.`, `Verified badge removed from ${prov!.tradeName}.`],
    REACTIVATE: [`${prov!.tradeName} reativado.`, `${prov!.tradeName} reactivated.`],
  };
  done(back, t(...okMsg[decision]));
}

/** Limite de mensagens à IA por cliente (redução de custo). 0 desliga a IA para clientes. */
export async function aiLimitAction(fd: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const { t } = await getT();
  const limit = z.coerce.number().int().min(0).max(100).parse(fd.get("limit"));
  await db
    .insert(platformSettings)
    .values({ key: AI_LIMIT_KEY, value: { limit } })
    .onConflictDoUpdate({ target: platformSettings.key, set: { value: { limit }, updatedAt: new Date() } });
  await audit(admin.id, "settings.ai_limit", "platform_settings", AI_LIMIT_KEY, { limit });
  done("/admin", t(`Limite atualizado: ${limit} mensagens por cliente.`, `Limit updated: ${limit} messages per customer.`));
}

export async function reviewModerationAction(fd: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const id = s.parse(fd.get("reviewId"));
  const status = z.enum(["PUBLISHED", "REJECTED"]).parse(fd.get("status"));
  const [r] = await db.update(reviews).set({ status, moderatedById: admin.id, moderatedAt: new Date() }).where(eq(reviews.id, id)).returning();
  if (r) await refreshProviderMetrics(r.providerId);
  await audit(admin.id, `review.${status.toLowerCase()}`, "review", id);
  done("/admin/avaliacoes", status === "PUBLISHED" ? "Avaliação publicada." : "Avaliação rejeitada.");
}

const catSchema = z.object({
  name: z.string().trim().min(2).max(60),
  group: z.string().trim().min(2).max(60),
  icon: z.string().trim().max(40).default("sparkles"),
  parentId: z.string().optional(),
  sortOrder: z.coerce.number().int().default(0),
  estPerGuestMin: z.string().optional(),
  estPerGuestMax: z.string().optional(),
  estFixedMin: z.string().optional(),
  estFixedMax: z.string().optional(),
  aiKeywords: z.string().optional(),
});

export async function saveCategoryAction(fd: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const raw = Object.fromEntries([...fd.entries()].filter(([, v]) => v !== ""));
  const parsed = catSchema.safeParse(raw);
  if (!parsed.success) redirect(`/admin/categorias?erro=${encodeURIComponent(parsed.error.issues[0].path.join(".") + ": " + parsed.error.issues[0].message)}`);
  const d = parsed.data;
  const values = {
    name: d.name, group: d.group, icon: d.icon, parentId: d.parentId ?? null, sortOrder: d.sortOrder,
    estPerGuestMin: reaisToCents(d.estPerGuestMin), estPerGuestMax: reaisToCents(d.estPerGuestMax),
    estFixedMin: reaisToCents(d.estFixedMin), estFixedMax: reaisToCents(d.estFixedMax),
    aiKeywords: (d.aiKeywords ?? "").split(",").map((k) => k.trim()).filter(Boolean),
  };
  const id = fd.get("id");
  if (typeof id === "string" && id) {
    await db.update(categories).set(values).where(eq(categories.id, id));
    await audit(admin.id, "category.update", "category", id);
  } else {
    const slug = slugify(d.name);
    if (await db.query.categories.findFirst({ where: eq(categories.slug, slug) })) redirect(`/admin/categorias?erro=${encodeURIComponent("Já existe uma categoria com este nome")}`);
    const [c] = await db.insert(categories).values({ ...values, slug }).returning();
    await audit(admin.id, "category.create", "category", c.id);
  }
  invalidateCatalogCache();
  done("/admin/categorias", "Categoria salva.");
}

export async function toggleCategoryAction(fd: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const id = s.parse(fd.get("id"));
  const c = await db.query.categories.findFirst({ where: eq(categories.id, id) });
  if (c) await db.update(categories).set({ active: !c.active }).where(eq(categories.id, id));
  await audit(admin.id, "category.toggle", "category", id);
  invalidateCatalogCache();
  done("/admin/categorias", c?.active ? "Categoria desativada." : "Categoria ativada.");
}

export async function userStatusAction(fd: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const id = s.parse(fd.get("userId"));
  if (id === admin.id) done("/admin/usuarios", "Você não pode alterar a própria conta.");
  const status = z.enum(["ACTIVE", "SUSPENDED"]).parse(fd.get("status"));
  const target = await db.query.users.findFirst({ where: eq(users.id, id), columns: { status: true } });
  if (!target || target.status === "ANONYMIZED") fail("/admin/usuarios", "Contas anonimizadas não podem ser reativadas.");
  await db.update(users).set({ status }).where(eq(users.id, id));
  if (status === "SUSPENDED") await db.delete(sessions).where(eq(sessions.userId, id));
  await audit(admin.id, `user.${status.toLowerCase()}`, "user", id);
  done("/admin/usuarios", "Usuário atualizado.");
}

export async function complaintAction(fd: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const id = s.parse(fd.get("complaintId"));
  const status = z.enum(["IN_REVIEW", "RESOLVED", "DISMISSED"]).parse(fd.get("status"));
  const resolution = z.string().trim().max(1000).parse(fd.get("resolution") ?? "");
  const [c] = await db.update(complaints).set({ status, resolution: resolution || null }).where(eq(complaints.id, id)).returning();
  if (c && status !== "IN_REVIEW") await notify(c.reporterId, "COMPLAINT_UPDATE", "Sua reclamação foi analisada", resolution || "Status atualizado.", "/painel");
  await audit(admin.id, `complaint.${status.toLowerCase()}`, "complaint", id);
  done("/admin/usuarios", "Reclamação atualizada.");
}

/** Dá ou tira o papel de administrador de uma conta real (nunca a própria, nunca contas demo). */
export async function userRoleAction(fd: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const id = s.parse(fd.get("userId"));
  if (id === admin.id) fail("/admin/usuarios", "Você não pode alterar a própria conta.");
  const role = z.enum(["ADMIN", "CONSUMER"]).parse(fd.get("role"));
  const target = await db.query.users.findFirst({ where: eq(users.id, id) });
  if (!target || target.isDemo || target.status !== "ACTIVE") fail("/admin/usuarios", "Só contas reais e ativas podem virar administradoras.");
  if (role === "ADMIN" && target.role === "PROVIDER") fail("/admin/usuarios", "Contas de fornecedor não podem ser administradoras. Use uma conta de cliente.");
  if (role === "CONSUMER" && target.role !== "ADMIN") fail("/admin/usuarios", "Esta conta não é administradora.");
  await db.update(users).set({ role }).where(eq(users.id, id));
  await db.delete(sessions).where(eq(sessions.userId, id)); // novo papel vale a partir do próximo login
  await audit(admin.id, role === "ADMIN" ? "user.grant_admin" : "user.revoke_admin", "user", id);
  done("/admin/usuarios", role === "ADMIN" ? "Conta promovida a administradora. Ela precisa entrar de novo." : "Acesso de administrador removido.");
}

/**
 * Remove todos os dados de demonstração. Só um administrador REAL (não demo) pode executar, e precisa
 * digitar REMOVER. Irreversível: as contas demo (inclusive admin@planfest.demo) deixam de existir.
 */
export async function purgeDemoAction(fd: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const me = await db.query.users.findFirst({ where: eq(users.id, admin.id), columns: { isDemo: true } });
  if (me?.isDemo) fail("/admin/lancamento", "Entre com uma conta de administrador real para remover os dados de demonstração.");
  if (String(fd.get("confirm") ?? "").trim().toUpperCase() !== "REMOVER") fail("/admin/lancamento", "Digite REMOVER para confirmar.");
  const result = await purgeDemoData();
  await audit(admin.id, "demo.purge", "platform", "demo", result);
  invalidateCatalogCache();
  revalidatePath("/", "layout");
  done("/admin/lancamento", `Dados de demonstração removidos: ${result.fornecedores ?? 0} fornecedores e ${result.usuarios ?? 0} contas.`);
}

/** Envia um e-mail de teste para o próprio administrador e mostra o erro do provedor, se houver. */
export async function sendTestEmailAction() {
  const admin = await requireUser(["ADMIN"]);
  const rl = await rateLimit(`mailtest:${admin.id}`, 5, 15 * 60_000);
  if (!rl.ok) fail("/admin/lancamento", "Muitos testes seguidos. Aguarde alguns minutos.");
  const r = await sendMailDetailed(testMail(admin.email));
  await audit(admin.id, "email.test", "platform", "email", { ok: r.ok });
  if (!r.ok) fail("/admin/lancamento", `O envio falhou. ${explainMailError(r.error)} (Detalhe: ${r.error.slice(0, 120)})`);
  done("/admin/lancamento", `E-mail de teste enviado para ${admin.email}. Confira a caixa de entrada e o spam.`);
}

// ───────────── Conversa com o fornecedor ─────────────

/** Devolve { error } (o texto continua no formulário); no sucesso volta para a conversa. */
export async function adminThreadMessageAction(_prev: { error?: string } | undefined, fd: FormData): Promise<{ error?: string } | undefined> {
  const admin = await requireUser(["ADMIN"]);
  const { t } = await getT();
  const providerId = String(fd.get("providerId") ?? "");
  const rl = await rateLimit(`adminmsg:${admin.id}`, LIMITS.adminMessage.limit, LIMITS.adminMessage.windowMs);
  if (!rl.ok) return { error: t("Muitas mensagens em pouco tempo. Tente de novo em alguns minutos.", "Too many messages in a short time. Try again in a few minutes.") };
  try {
    await postAdminThreadMessage({ providerId, authorId: admin.id, fromAdmin: true, body: String(fd.get("body") ?? "") });
  } catch (e) {
    if (e instanceof BusinessRuleError) return { error: e.message };
    throw e;
  }
  await audit(admin.id, "provider.admin_message", "provider", providerId);
  revalidatePath("/admin/mensagens");
  redirect(`/admin/mensagens/${providerId}?ok=${encodeURIComponent("Mensagem enviada. O fornecedor foi avisado.")}`);
}
