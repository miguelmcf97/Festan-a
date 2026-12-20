/**
 * Planfest — modelo de dados (Drizzle ORM / PostgreSQL)
 *
 * Convenções:
 * - Valores monetários em CENTAVOS (integer). Nunca float.
 * - Código em inglês; interface em português.
 * - Registros de demonstração têm isDemo = true e são sinalizados na interface.
 * - Solicitação (quote_requests) ≠ Proposta (proposals) ≠ Contratação (bookings).
 *   Ver docs/REGRAS_DE_NEGOCIO.md.
 */
import { relations, sql } from "drizzle-orm";
import {
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
/** Bytes de arquivo (fotos e documentos enviados pelo fornecedor). */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// ───────────────────────────── Enums ─────────────────────────────

export const roleEnum = pgEnum("role", ["CONSUMER", "PROVIDER", "ADMIN"]);
export const userStatusEnum = pgEnum("user_status", ["ACTIVE", "SUSPENDED", "ANONYMIZED"]);
export const docTypeEnum = pgEnum("doc_type", ["CPF", "CNPJ"]);
export const providerStatusEnum = pgEnum("provider_status", [
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
  "SUSPENDED",
]);
export const verificationEnum = pgEnum("verification_level", ["UNVERIFIED", "VERIFIED"]);
export const providerPlanEnum = pgEnum("provider_plan", ["FREE", "PRO"]);
export const priceTypeEnum = pgEnum("price_type", ["FIXED", "FROM", "PER_PERSON", "ON_REQUEST"]);
export const availabilityStatusEnum = pgEnum("availability_status", ["BLOCKED", "BOOKED"]);
export const eventTypeEnum = pgEnum("event_type", [
  "ANIVERSARIO",
  "ANIVERSARIO_INFANTIL",
  "QUINZE_ANOS",
  "CASAMENTO",
  "CHA_DE_BEBE",
  "CHA_REVELACAO",
  "FORMATURA",
  "CORPORATIVO",
  "FAMILIAR",
  "TEMATICA",
  "OUTRO",
]);
export const eventStatusEnum = pgEnum("event_status", [
  "PLANNING",
  "REQUESTING",
  "CONTRACTING",
  "DONE",
  "CANCELLED",
]);
export const planSourceEnum = pgEnum("plan_source", ["AI", "USER"]);
export const planPriorityEnum = pgEnum("plan_priority", ["ESSENTIAL", "RECOMMENDED", "OPTIONAL"]);
export const aiRoleEnum = pgEnum("ai_role", ["USER", "ASSISTANT", "TOOL"]);
export const quoteStatusEnum = pgEnum("quote_status", [
  "NEW", // Nova solicitação
  "IN_REVIEW", // Em análise
  "AWAITING_INFO", // Aguardando informações
  "QUOTED", // Orçamento enviado
  "PROPOSAL_ACCEPTED", // Proposta aceita (reserva pendente de confirmação)
  "BOOKED", // Contratação confirmada
  "COMPLETED", // Concluída
  "CANCELLED", // Cancelada
  "DECLINED", // Recusada
]);
export const quoteMessageKindEnum = pgEnum("quote_message_kind", ["MESSAGE", "INFO_REQUEST", "SYSTEM"]);
export const proposalStatusEnum = pgEnum("proposal_status", [
  "SENT",
  "ACCEPTED",
  "REJECTED",
  "EXPIRED",
  "WITHDRAWN",
]);
export const bookingStatusEnum = pgEnum("booking_status", [
  "PENDING_CONFIRMATION", // reserva: cliente aceitou, prestador ainda não confirmou
  "CONFIRMED", // contratação confirmada
  "COMPLETED",
  "CANCELLED",
]);
export const reviewStatusEnum = pgEnum("review_status", ["PENDING", "PUBLISHED", "REJECTED"]);
export const complaintStatusEnum = pgEnum("complaint_status", ["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"]);
export const transactionTypeEnum = pgEnum("transaction_type", [
  "PAYMENT",
  "PAYOUT",
  "PLATFORM_FEE",
  "REFUND",
  "SUBSCRIPTION",
]);
export const transactionStatusEnum = pgEnum("transaction_status", ["PENDING", "SUCCEEDED", "FAILED", "REFUNDED"]);

// ───────────────────────────── Identidade ─────────────────────────────

export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("CONSUMER"),
  status: userStatusEnum("status").notNull().default("ACTIVE"),
  lgpdConsentAt: timestamp("lgpd_consent_at", { withTimezone: true }).notNull(),
  marketingConsent: boolean("marketing_consent").notNull().default(false),
  /** Quando a pessoa confirmou, com o código enviado por e-mail, que o endereço é dela. */
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    tokenHash: text("token_hash").notNull().unique(), // SHA-256; o token só existe no cookie httpOnly
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

// ───────────────────────────── Catálogo ─────────────────────────────

export const categories = pgTable("categories", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  icon: text("icon").notNull().default("sparkles"),
  description: text("description"),
  group: text("group_name").notNull().default("Serviços"),
  parentId: text("parent_id"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  // Heurísticas para a IA (editáveis no admin). Sempre apresentadas como ESTIMATIVA.
  aiKeywords: text("ai_keywords").array().notNull().default(sql`'{}'::text[]`),
  estPerGuestMin: integer("est_per_guest_min"),
  estPerGuestMax: integer("est_per_guest_max"),
  estFixedMin: integer("est_fixed_min"),
  estFixedMax: integer("est_fixed_max"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const locations = pgTable("locations", {
  id: id(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull().default("RJ"),
  slug: text("slug").notNull().unique(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  zone: text("zone"),
  active: boolean("active").notNull().default(true),
  // curated = lista de referência da praça (filtros do cliente e IA). Locais digitados pelo
  // fornecedor no cadastro (qualquer bairro/cidade do Brasil) entram com curated = false.
  curated: boolean("curated").notNull().default(true),
  ibgeCode: text("ibge_code"),
  // NEIGHBORHOOD = coordenadas do bairro; CITY = centro do município (bairro não localizado)
  precision: text("precision").notNull().default("NEIGHBORHOOD"),
});

// ───────────────────────────── Prestadores ─────────────────────────────

export const providers = pgTable(
  "providers",
  {
    id: id(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id),
    slug: text("slug").notNull().unique(),
    tradeName: text("trade_name").notNull(),
    legalName: text("legal_name"),
    docType: docTypeEnum("doc_type").notNull(),
    document: text("document").notNull(), // nunca exibido publicamente
    responsibleName: text("responsible_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    whatsapp: text("whatsapp"),
    /** Endereço da base (privado: só o dono e a administração veem). CEP só com dígitos. */
    cep: text("cep"),
    addressLine: text("address_line"),
    addressNumber: text("address_number"),
    addressComplement: text("address_complement"),
    locationId: text("location_id")
      .notNull()
      .references(() => locations.id),
    serviceRadiusKm: integer("service_radius_km").notNull().default(25),
    description: text("description").notNull(),
    shortPitch: text("short_pitch"),
    coverTone: text("cover_tone").notNull().default("violet"),
    priceMin: integer("price_min"),
    priceMax: integer("price_max"),
    priceNote: text("price_note"),
    minGuests: integer("min_guests"),
    maxGuests: integer("max_guests"),
    status: providerStatusEnum("status").notNull().default("PENDING_REVIEW"),
    verification: verificationEnum("verification").notNull().default("UNVERIFIED"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    plan: providerPlanEnum("plan").notNull().default("FREE"),
    avgRating: doublePrecision("avg_rating"),
    reviewCount: integer("review_count").notNull().default(0),
    responseRate: doublePrecision("response_rate"),
    avgResponseHrs: doublePrecision("avg_response_hrs"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("providers_status_loc_idx").on(t.status, t.locationId)],
);

export const providerCategories = pgTable(
  "provider_categories",
  {
    providerId: text("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  // Regra de negócio: um fornecedor pode atuar em até MAX_PROVIDER_CATEGORIES categorias (validado na aplicação).
  (t) => [primaryKey({ columns: [t.providerId, t.categoryId] }), index("provider_categories_category_idx").on(t.categoryId)],
);

export const providerServiceAreas = pgTable(
  "provider_service_areas",
  {
    providerId: text("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    locationId: text("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.providerId, t.locationId] })],
);

/**
 * Cobertura: municípios (IBGE) que o fornecedor atende, dentro de PROVIDER_UFS.
 * Com cobertura informada, a busca e a IA usam só ela; sem cobertura (cadastros antigos), vale o raio em km.
 */
export const providerCoverage = pgTable(
  "provider_coverage",
  {
    providerId: text("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    ibgeCode: text("ibge_code").notNull(),
    city: text("city").notNull(),
    uf: text("uf").notNull(),
  },
  (t) => [primaryKey({ columns: [t.providerId, t.ibgeCode] }), index("provider_coverage_city_idx").on(t.ibgeCode)],
);

/**
 * Conversa entre a administração e cada fornecedor (pendências de cadastro, verificação, avisos).
 * fromAdmin = true: escrita pela equipe; readAt = quando o outro lado leu.
 */
export const providerAdminMessages = pgTable(
  "provider_admin_messages",
  {
    id: id(),
    providerId: text("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => users.id, { onDelete: "set null" }),
    fromAdmin: boolean("from_admin").notNull(),
    body: text("body").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("provider_admin_messages_provider_idx").on(t.providerId, t.createdAt)],
);

export const services = pgTable("services", {
  id: id(),
  providerId: text("provider_id")
    .notNull()
    .references(() => providers.id, { onDelete: "cascade" }),
  categoryId: text("category_id")
    .notNull()
    .references(() => categories.id),
  name: text("name").notNull(),
  description: text("description"),
  kind: text("kind").notNull().default("SERVICE"), // SERVICE | PRODUCT
  priceType: priceTypeEnum("price_type").notNull().default("ON_REQUEST"),
  priceMin: integer("price_min"),
  priceMax: integer("price_max"),
  capacityMin: integer("capacity_min"),
  capacityMax: integer("capacity_max"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const portfolioItems = pgTable("portfolio_items", {
  id: id(),
  providerId: text("provider_id")
    .notNull()
    .references(() => providers.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  caption: text("caption"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

export const mediaKindEnum = pgEnum("media_kind", ["PHOTO", "DOCUMENT"]);

/**
 * Arquivos enviados pelo fornecedor, guardados no próprio Postgres (funciona igual na Netlify e na VPS).
 * PHOTO: galeria pública (card e perfil). DOCUMENT: comprovante para o selo — só o dono e o admin veem.
 * Fotos são reduzidas no navegador antes do envio (≤ 1600 px, JPEG).
 */
export const providerMedia = pgTable(
  "provider_media",
  {
    id: id(),
    providerId: text("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    kind: mediaKindEnum("kind").notNull(),
    contentType: text("content_type").notNull(),
    bytes: bytea("bytes").notNull(),
    size: integer("size").notNull(),
    fileName: text("file_name"),
    caption: text("caption"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("provider_media_provider_kind_idx").on(t.providerId, t.kind, t.sortOrder)],
);

export const availability = pgTable(
  "availability",
  {
    id: id(),
    providerId: text("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    status: availabilityStatusEnum("status").notNull(),
    note: text("note"),
  },
  (t) => [uniqueIndex("availability_provider_date_uq").on(t.providerId, t.date)],
);

// ───────────────────────────── Eventos e planejamento ─────────────────────────────

export const events = pgTable(
  "events",
  {
    id: id(),
    ownerId: text("owner_id").references(() => users.id),
    anonymousKey: text("anonymous_key"),
    type: eventTypeEnum("type").notNull().default("OUTRO"),
    title: text("title").notNull(),
    date: date("date", { mode: "string" }),
    dateFlexible: boolean("date_flexible").notNull().default(false),
    locationId: text("location_id").references(() => locations.id),
    locationText: text("location_text"),
    guests: integer("guests"),
    budgetTotal: integer("budget_total"),
    hasVenue: boolean("has_venue"),
    preferences: jsonb("preferences").$type<Record<string, unknown>>().notNull().default({}),
    status: eventStatusEnum("status").notNull().default("PLANNING"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("events_owner_idx").on(t.ownerId), index("events_anon_idx").on(t.anonymousKey)],
);

export const eventPlans = pgTable(
  "event_plans",
  {
    id: id(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    source: planSourceEnum("source").notNull().default("AI"),
    summary: text("summary").notNull(),
    savingsTips: text("savings_tips").array().notNull().default(sql`'{}'::text[]`),
    warnings: text("warnings").array().notNull().default(sql`'{}'::text[]`),
    promptVersion: text("prompt_version"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("event_plans_event_version_uq").on(t.eventId, t.version)],
);

export const planItems = pgTable("plan_items", {
  id: id(),
  planId: text("plan_id")
    .notNull()
    .references(() => eventPlans.id, { onDelete: "cascade" }),
  categoryId: text("category_id")
    .notNull()
    .references(() => categories.id),
  priority: planPriorityEnum("priority").notNull(),
  estMin: integer("est_min").notNull(), // ESTIMATIVA — não é orçamento
  estMax: integer("est_max").notNull(),
  allocated: integer("allocated").notNull(),
  rationale: text("rationale"),
  included: boolean("included").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

// ───────────────────────────── IA ─────────────────────────────

export const aiConversations = pgTable(
  "ai_conversations",
  {
    id: id(),
    userId: text("user_id").references(() => users.id),
    anonymousKey: text("anonymous_key"),
    // Chave do visitante que iniciou a conversa (não é apagada no login): a conversa mantém o
    // saldo de mensagens que tinha como visitante, sem trocar pelo saldo da conta.
    originAnonKey: text("origin_anon_key"),
    eventId: text("event_id").references(() => events.id),
    provider: text("provider").notNull(), // anthropic | demo-rules
    model: text("model").notNull(),
    promptVersion: text("prompt_version").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    costMicroUsd: integer("cost_micro_usd").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("ai_conv_anon_idx").on(t.anonymousKey), index("ai_conv_user_idx").on(t.userId), index("ai_conv_origin_idx").on(t.originAnonKey)],
);

export const aiMessages = pgTable(
  "ai_messages",
  {
    id: id(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => aiConversations.id, { onDelete: "cascade" }),
    role: aiRoleEnum("role").notNull(),
    content: text("content").notNull(),
    // Mensagem do cliente que entra no limite de mensagens. Falhas da IA ficam fora (false).
    countsTowardLimit: boolean("counts_toward_limit").notNull().default(true),
    toolName: text("tool_name"),
    payload: jsonb("payload"),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    /** Avaliação da pessoa sobre a resposta da IA: 1 = ajudou, -1 = não ajudou. */
    feedback: integer("feedback"),
    feedbackNote: text("feedback_note"),
    feedbackAt: timestamp("feedback_at", { withTimezone: true }),
    /** Versão do prompt que gerou a resposta (para comparar versões pela avaliação). */
    promptVersion: text("prompt_version"),
    createdAt: createdAt(),
  },
  (t) => [index("ai_msg_conv_idx").on(t.conversationId, t.createdAt)],
);

// ───────────────────────────── Solicitação → Proposta → Contratação ─────────────────────────────

export const quoteRequests = pgTable(
  "quote_requests",
  {
    id: id(),
    eventId: text("event_id")
      .notNull()
      .references(() => events.id),
    consumerId: text("consumer_id")
      .notNull()
      .references(() => users.id),
    providerId: text("provider_id")
      .notNull()
      .references(() => providers.id),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id),
    serviceId: text("service_id").references(() => services.id),
    description: text("description").notNull(),
    budget: integer("budget"),
    status: quoteStatusEnum("status").notNull().default("NEW"),
    viaAi: boolean("via_ai").notNull().default(false),
    firstResponseAt: timestamp("first_response_at", { withTimezone: true }),
    closedReason: text("closed_reason"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("quote_event_provider_category_uq").on(t.eventId, t.providerId, t.categoryId),
    index("quote_provider_status_idx").on(t.providerId, t.status),
    index("quote_consumer_idx").on(t.consumerId),
  ],
);

export const quoteMessages = pgTable("quote_messages", {
  id: id(),
  quoteRequestId: text("quote_request_id")
    .notNull()
    .references(() => quoteRequests.id, { onDelete: "cascade" }),
  authorId: text("author_id").references(() => users.id),
  kind: quoteMessageKindEnum("kind").notNull().default("MESSAGE"),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

export const proposals = pgTable("proposals", {
  id: id(),
  quoteRequestId: text("quote_request_id")
    .notNull()
    .references(() => quoteRequests.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),
  description: text("description").notNull(),
  conditions: text("conditions"),
  includes: text("includes").array().notNull().default(sql`'{}'::text[]`),
  validUntil: date("valid_until", { mode: "string" }).notNull(),
  status: proposalStatusEnum("status").notNull().default("SENT"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const bookings = pgTable("bookings", {
  id: id(),
  proposalId: text("proposal_id")
    .notNull()
    .unique()
    .references(() => proposals.id),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id),
  consumerId: text("consumer_id")
    .notNull()
    .references(() => users.id),
  providerId: text("provider_id")
    .notNull()
    .references(() => providers.id),
  amount: integer("amount").notNull(), // valor acordado — NÃO processado pela plataforma no MVP
  status: bookingStatusEnum("status").notNull().default("PENDING_CONFIRMATION"),
  // Prazo para o fornecedor confirmar a reserva (SLA) e controle dos avisos já enviados
  confirmBy: timestamp("confirm_by", { withTimezone: true }),
  reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
  overdueNoticeAt: timestamp("overdue_notice_at", { withTimezone: true }),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  cancelReason: text("cancel_reason"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ───────────────────────────── Reputação ─────────────────────────────

export const reviews = pgTable("reviews", {
  id: id(),
  bookingId: text("booking_id")
    .notNull()
    .unique() // uma avaliação por contratação concluída
    .references(() => bookings.id),
  providerId: text("provider_id")
    .notNull()
    .references(() => providers.id),
  authorId: text("author_id")
    .notNull()
    .references(() => users.id),
  rating: integer("rating").notNull(),
  comment: text("comment").notNull(),
  status: reviewStatusEnum("status").notNull().default("PENDING"),
  providerReply: text("provider_reply"),
  moderatedById: text("moderated_by_id").references(() => users.id),
  moderatedAt: timestamp("moderated_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const complaints = pgTable("complaints", {
  id: id(),
  reporterId: text("reporter_id")
    .notNull()
    .references(() => users.id),
  providerId: text("provider_id").references(() => providers.id),
  bookingId: text("booking_id").references(() => bookings.id),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: complaintStatusEnum("status").notNull().default("OPEN"),
  resolution: text("resolution"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ───────────────────────────── Notificações, finanças, governança ─────────────────────────────

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    link: text("link"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_read_idx").on(t.userId, t.readAt)],
);

/** Reservado para a integração de pagamentos (Fase 4). O MVP NÃO grava nada aqui. */
export const transactions = pgTable("transactions", {
  id: id(),
  bookingId: text("booking_id").references(() => bookings.id),
  type: transactionTypeEnum("type").notNull(),
  amount: integer("amount").notNull(),
  status: transactionStatusEnum("status").notNull().default("PENDING"),
  gateway: text("gateway"),
  externalId: text("external_id").unique(),
  meta: jsonb("meta"),
  createdAt: createdAt(),
});

export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    actorId: text("actor_id").references(() => users.id),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    meta: jsonb("meta"),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_entity_idx").on(t.entity, t.entityId)],
);

// ───────────────────────────── Relações (API de consulta) ─────────────────────────────

export const usersRelations = relations(users, ({ many }) => ({
  providers: many(providers),
  events: many(events),
  notifications: many(notifications),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  parent: one(categories, { fields: [categories.parentId], references: [categories.id], relationName: "tree" }),
  children: many(categories, { relationName: "tree" }),
  providerCategories: many(providerCategories),
}));

export const providersRelations = relations(providers, ({ one, many }) => ({
  owner: one(users, { fields: [providers.ownerId], references: [users.id] }),
  location: one(locations, { fields: [providers.locationId], references: [locations.id] }),
  categories: many(providerCategories),
  serviceAreas: many(providerServiceAreas),
  coverage: many(providerCoverage),
  adminMessages: many(providerAdminMessages),
  services: many(services),
  portfolio: many(portfolioItems),
  media: many(providerMedia),
  reviews: many(reviews),
  unavailable: many(availability),
}));

export const providerCategoriesRelations = relations(providerCategories, ({ one }) => ({
  provider: one(providers, { fields: [providerCategories.providerId], references: [providers.id] }),
  category: one(categories, { fields: [providerCategories.categoryId], references: [categories.id] }),
}));

export const providerServiceAreasRelations = relations(providerServiceAreas, ({ one }) => ({
  provider: one(providers, { fields: [providerServiceAreas.providerId], references: [providers.id] }),
  location: one(locations, { fields: [providerServiceAreas.locationId], references: [locations.id] }),
}));

export const servicesRelations = relations(services, ({ one }) => ({
  provider: one(providers, { fields: [services.providerId], references: [providers.id] }),
  category: one(categories, { fields: [services.categoryId], references: [categories.id] }),
}));

export const portfolioRelations = relations(portfolioItems, ({ one }) => ({
  provider: one(providers, { fields: [portfolioItems.providerId], references: [providers.id] }),
}));

export const providerMediaRelations = relations(providerMedia, ({ one }) => ({
  provider: one(providers, { fields: [providerMedia.providerId], references: [providers.id] }),
}));

export const availabilityRelations = relations(availability, ({ one }) => ({
  provider: one(providers, { fields: [availability.providerId], references: [providers.id] }),
}));

export const eventsRelations = relations(events, ({ one, many }) => ({
  owner: one(users, { fields: [events.ownerId], references: [users.id] }),
  location: one(locations, { fields: [events.locationId], references: [locations.id] }),
  plans: many(eventPlans),
  quoteRequests: many(quoteRequests),
  bookings: many(bookings),
}));

export const eventPlansRelations = relations(eventPlans, ({ one, many }) => ({
  event: one(events, { fields: [eventPlans.eventId], references: [events.id] }),
  items: many(planItems),
}));

export const planItemsRelations = relations(planItems, ({ one }) => ({
  plan: one(eventPlans, { fields: [planItems.planId], references: [eventPlans.id] }),
  category: one(categories, { fields: [planItems.categoryId], references: [categories.id] }),
}));

export const aiConversationsRelations = relations(aiConversations, ({ one, many }) => ({
  event: one(events, { fields: [aiConversations.eventId], references: [events.id] }),
  messages: many(aiMessages),
}));

export const aiMessagesRelations = relations(aiMessages, ({ one }) => ({
  conversation: one(aiConversations, { fields: [aiMessages.conversationId], references: [aiConversations.id] }),
}));

export const quoteRequestsRelations = relations(quoteRequests, ({ one, many }) => ({
  event: one(events, { fields: [quoteRequests.eventId], references: [events.id] }),
  consumer: one(users, { fields: [quoteRequests.consumerId], references: [users.id] }),
  provider: one(providers, { fields: [quoteRequests.providerId], references: [providers.id] }),
  category: one(categories, { fields: [quoteRequests.categoryId], references: [categories.id] }),
  service: one(services, { fields: [quoteRequests.serviceId], references: [services.id] }),
  messages: many(quoteMessages),
  proposals: many(proposals),
}));

export const quoteMessagesRelations = relations(quoteMessages, ({ one }) => ({
  quoteRequest: one(quoteRequests, { fields: [quoteMessages.quoteRequestId], references: [quoteRequests.id] }),
  author: one(users, { fields: [quoteMessages.authorId], references: [users.id] }),
}));

export const proposalsRelations = relations(proposals, ({ one }) => ({
  quoteRequest: one(quoteRequests, { fields: [proposals.quoteRequestId], references: [quoteRequests.id] }),
  booking: one(bookings, { fields: [proposals.id], references: [bookings.proposalId] }),
}));

export const bookingsRelations = relations(bookings, ({ one }) => ({
  proposal: one(proposals, { fields: [bookings.proposalId], references: [proposals.id] }),
  event: one(events, { fields: [bookings.eventId], references: [events.id] }),
  consumer: one(users, { fields: [bookings.consumerId], references: [users.id] }),
  provider: one(providers, { fields: [bookings.providerId], references: [providers.id] }),
  review: one(reviews, { fields: [bookings.id], references: [reviews.bookingId] }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  booking: one(bookings, { fields: [reviews.bookingId], references: [bookings.id] }),
  provider: one(providers, { fields: [reviews.providerId], references: [providers.id] }),
  author: one(users, { fields: [reviews.authorId], references: [users.id] }),
}));

export const complaintsRelations = relations(complaints, ({ one }) => ({
  reporter: one(users, { fields: [complaints.reporterId], references: [users.id] }),
  provider: one(providers, { fields: [complaints.providerId], references: [providers.id] }),
}));

/**
 * Limites de tentativas (login, cadastro, IA, uploads) guardados no banco: valem para todas as
 * instâncias (na Netlify cada função tem memória própria, então um limite em memória era fraco).
 */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

// ───────────────── E-mail: confirmação de endereço e recuperação de senha ─────────────────

export const emailTokenPurposeEnum = pgEnum("email_token_purpose", ["VERIFY_EMAIL", "RESET_PASSWORD"]);

/**
 * Códigos de confirmação (6 dígitos, 15 min, 5 tentativas) e links de redefinição de senha
 * (30 min, uso único). Só o hash SHA-256 fica no banco; o valor existe apenas no e-mail.
 */
export const emailTokens = pgTable(
  "email_tokens",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: emailTokenPurposeEnum("purpose").notNull(),
    tokenHash: text("token_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("email_tokens_user_idx").on(t.userId, t.purpose), uniqueIndex("email_tokens_hash_idx").on(t.tokenHash)],
);

/**
 * Metadados do próprio banco. `environment = production` é gravado pelo build de produção e impede
 * que um deploy de prévia (deploy preview / branch deploy) rode migrações ou seed neste banco.
 */
export const appMeta = pgTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: updatedAt(),
});

// ───────────────────────────── Página do evento (anfitrião) ─────────────────────────────

export const siteStatusEnum = pgEnum("site_status", ["DRAFT", "PUBLISHED"]);
export const rsvpStatusEnum = pgEnum("rsvp_status", ["PENDING", "YES", "NO"]);
/** DECLARED: o convidado informou que fez o Pix. CONFIRMED: o anfitrião confirmou o recebimento. */
export const contributionStatusEnum = pgEnum("contribution_status", ["DECLARED", "CONFIRMED", "CANCELLED"]);
/** Resposta "vou" de quem abriu o link da festa: o anfitrião aprova (ou não) a presença e os acompanhantes. */
export const guestApprovalEnum = pgEnum("guest_approval", ["PENDING", "APPROVED", "DECLINED"]);

/**
 * Página do evento criada pelo cliente (anfitrião): identidade própria, convites privados por link pessoal,
 * confirmação de presença e presentes em dinheiro via Pix DO ANFITRIÃO. A Planfest não recebe nem repassa dinheiro
 * (sem `transactions`): os valores são informados pelos convidados e confirmados pelo anfitrião.
 */
export const eventSites = pgTable(
  "event_sites",
  {
    id: id(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventId: text("event_id").references(() => events.id, { onDelete: "set null" }),
    status: siteStatusEnum("status").notNull().default("DRAFT"),
    title: text("title").notNull(),
    hosts: text("hosts"),
    story: text("story"),
    date: date("date", { mode: "string" }),
    time: text("time"),
    venueName: text("venue_name"),
    venueAddress: text("venue_address"),
    dressCode: text("dress_code"),
    /** Modelo de layout por tipo de festa (src/lib/site-templates.ts); `theme` = paleta do modelo. */
    template: text("template").notNull().default("classico"),
    theme: text("theme").notNull().default("pitanga"),
    /** Link único da festa (/convite/{inviteToken}); trocar o token desativa o link antigo. */
    inviteToken: text("invite_token").notNull().unique(),
    maxCompanions: integer("max_companions").notNull().default(4),
    /** Programação: uma linha por item ("16:00 Cerimônia"). */
    schedule: text("schedule"),
    /** Vídeos por link (YouTube, Vimeo, Google Drive): [{ provider, id, url }]. */
    videos: jsonb("videos").$type<{ provider: "youtube" | "vimeo" | "drive"; id: string; url: string }[]>().notNull().default([]),
    rsvpDeadline: date("rsvp_deadline", { mode: "string" }),
    giftsEnabled: boolean("gifts_enabled").notNull().default(true),
    giftsIntro: text("gifts_intro"),
    pixKey: text("pix_key"),
    pixName: text("pix_name"),
    pixCity: text("pix_city"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("event_sites_owner_idx").on(t.ownerId)],
);

/** Fotos da página (capa = sortOrder 0). Mesma regra de provider_media: nunca carregar `bytes` em listagens. */
export const eventSiteMedia = pgTable(
  "event_site_media",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => eventSites.id, { onDelete: "cascade" }),
    contentType: text("content_type").notNull(),
    bytes: bytea("bytes").notNull(),
    size: integer("size").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("event_site_media_site_idx").on(t.siteId, t.sortOrder)],
);

/** Convidado: o link pessoal /convite/{token} é a única forma de ver a página publicada. */
export const eventGuests = pgTable(
  "event_guests",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => eventSites.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    name: text("name").notNull(),
    groupName: text("group_name"),
    maxCompanions: integer("max_companions").notNull().default(0),
    rsvp: rsvpStatusEnum("rsvp").notNull().default("PENDING"),
    /** Resposta pelo link da festa (true) ou convite cadastrado pelo anfitrião (false, já aprovado). */
    viaLink: boolean("via_link").notNull().default(false),
    approval: guestApprovalEnum("approval").notNull().default("PENDING"),
    companions: integer("companions").notNull().default(0),
    companionNames: text("companion_names"),
    message: text("message"),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("event_guests_site_idx").on(t.siteId)],
);

export const eventGifts = pgTable(
  "event_gifts",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => eventSites.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    amount: integer("amount"), // centavos; null = valor livre
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("event_gifts_site_idx").on(t.siteId)],
);

export const giftContributions = pgTable(
  "gift_contributions",
  {
    id: id(),
    siteId: text("site_id")
      .notNull()
      .references(() => eventSites.id, { onDelete: "cascade" }),
    giftId: text("gift_id").references(() => eventGifts.id, { onDelete: "set null" }),
    guestId: text("guest_id").references(() => eventGuests.id, { onDelete: "set null" }),
    guestName: text("guest_name").notNull(),
    amount: integer("amount").notNull(), // centavos
    message: text("message"),
    status: contributionStatusEnum("status").notNull().default("DECLARED"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("gift_contributions_site_idx").on(t.siteId, t.status)],
);

/** Comprovante do Pix anexado pelo convidado (imagem ou PDF). Só o anfitrião vê; nunca carregar `bytes` em listagens. */
export const contributionReceipts = pgTable("contribution_receipts", {
  id: id(),
  contributionId: text("contribution_id")
    .notNull()
    .unique()
    .references(() => giftContributions.id, { onDelete: "cascade" }),
  contentType: text("content_type").notNull(),
  bytes: bytea("bytes").notNull(),
  size: integer("size").notNull(),
  createdAt: createdAt(),
});

export const eventSitesRelations = relations(eventSites, ({ one, many }) => ({
  owner: one(users, { fields: [eventSites.ownerId], references: [users.id] }),
  event: one(events, { fields: [eventSites.eventId], references: [events.id] }),
  guests: many(eventGuests),
  gifts: many(eventGifts),
  contributions: many(giftContributions),
  media: many(eventSiteMedia),
}));
export const eventGuestsRelations = relations(eventGuests, ({ one }) => ({ site: one(eventSites, { fields: [eventGuests.siteId], references: [eventSites.id] }) }));
export const eventGiftsRelations = relations(eventGifts, ({ one, many }) => ({
  site: one(eventSites, { fields: [eventGifts.siteId], references: [eventSites.id] }),
  contributions: many(giftContributions),
}));
export const giftContributionsRelations = relations(giftContributions, ({ one }) => ({
  receipt: one(contributionReceipts, { fields: [giftContributions.id], references: [contributionReceipts.contributionId] }),
  site: one(eventSites, { fields: [giftContributions.siteId], references: [eventSites.id] }),
  gift: one(eventGifts, { fields: [giftContributions.giftId], references: [eventGifts.id] }),
  guest: one(eventGuests, { fields: [giftContributions.guestId], references: [eventGuests.id] }),
}));
export const eventSiteMediaRelations = relations(eventSiteMedia, ({ one }) => ({ site: one(eventSites, { fields: [eventSiteMedia.siteId], references: [eventSites.id] }) }));
export const providerCoverageRelations = relations(providerCoverage, ({ one }) => ({ provider: one(providers, { fields: [providerCoverage.providerId], references: [providers.id] }) }));
export const providerAdminMessagesRelations = relations(providerAdminMessages, ({ one }) => ({
  provider: one(providers, { fields: [providerAdminMessages.providerId], references: [providers.id] }),
  author: one(users, { fields: [providerAdminMessages.authorId], references: [users.id] }),
}));
