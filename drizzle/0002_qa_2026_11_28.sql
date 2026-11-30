CREATE TYPE "public"."media_kind" AS ENUM('PHOTO', 'DOCUMENT');--> statement-breakpoint
CREATE TABLE "provider_media" (
	"id" text PRIMARY KEY NOT NULL,
	"provider_id" text NOT NULL,
	"kind" "media_kind" NOT NULL,
	"content_type" text NOT NULL,
	"bytes" "bytea" NOT NULL,
	"size" integer NOT NULL,
	"file_name" text,
	"caption" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "provider_categories_provider_uq";--> statement-breakpoint
ALTER TABLE "ai_messages" ADD COLUMN "counts_toward_limit" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "confirm_by" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "reminder_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "overdue_notice_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "provider_media" ADD CONSTRAINT "provider_media_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provider_media_provider_kind_idx" ON "provider_media" USING btree ("provider_id","kind","sort_order");--> statement-breakpoint
CREATE INDEX "provider_categories_category_idx" ON "provider_categories" USING btree ("category_id");--> statement-breakpoint
-- ── Ajustes de dados do teste de usabilidade de 28/11/2026 ──
-- 1) Reservas pendentes ganham prazo de confirmação (48 h após o aceite).
UPDATE "bookings" SET "confirm_by" = "created_at" + interval '48 hours' WHERE "status" = 'PENDING_CONFIRMATION' AND "confirm_by" IS NULL;--> statement-breakpoint
-- 2) Mensagens que a IA não processou (resposta genérica sem nenhuma alteração) deixam de contar no limite.
UPDATE "ai_messages" u SET "counts_toward_limit" = false
WHERE u."role" = 'USER' AND EXISTS (
  SELECT 1 FROM "ai_messages" a
  WHERE a."conversation_id" = u."conversation_id" AND a."role" = 'ASSISTANT' AND a."created_at" >= u."created_at"
    AND a."content" IN ('Atualizei seu planejamento. Dá uma olhada nos detalhes abaixo.', 'I updated your plan. Take a look at the details below.')
    AND NOT EXISTS (
      SELECT 1 FROM "ai_messages" u2
      WHERE u2."conversation_id" = u."conversation_id" AND u2."role" = 'USER' AND u2."created_at" > u."created_at" AND u2."created_at" <= a."created_at"
    )
);--> statement-breakpoint
-- 3) Notificações antigas que apontavam para o painel genérico passam a abrir o item vinculado.
UPDATE "notifications" n SET "link" = '/fornecedor/oportunidades/' || (
  SELECT q."id" FROM "quote_requests" q JOIN "providers" p ON p."id" = q."provider_id"
  WHERE p."owner_id" = n."user_id" ORDER BY abs(extract(epoch FROM (q."created_at" - n."created_at"))) LIMIT 1)
WHERE n."type" = 'QUOTE_NEW' AND n."link" = '/fornecedor'
  AND EXISTS (SELECT 1 FROM "quote_requests" q JOIN "providers" p ON p."id" = q."provider_id" WHERE p."owner_id" = n."user_id");--> statement-breakpoint
UPDATE "notifications" n SET "link" = '/painel/solicitacoes/' || (
  SELECT pr."quote_request_id" FROM "proposals" pr JOIN "quote_requests" q ON q."id" = pr."quote_request_id"
  WHERE q."consumer_id" = n."user_id" ORDER BY abs(extract(epoch FROM (pr."created_at" - n."created_at"))) LIMIT 1)
WHERE n."type" = 'PROPOSAL_RECEIVED' AND n."link" = '/painel'
  AND EXISTS (SELECT 1 FROM "proposals" pr JOIN "quote_requests" q ON q."id" = pr."quote_request_id" WHERE q."consumer_id" = n."user_id");--> statement-breakpoint
-- 4) Mais bairros da capital (coordenadas aproximadas do centro do bairro).
INSERT INTO "locations" ("id", "name", "city", "state", "slug", "lat", "lng", "zone", "active") VALUES
  (gen_random_uuid()::text, 'Flamengo', 'Rio de Janeiro', 'RJ', 'flamengo-rio-de-janeiro', -22.9329, -43.1758, 'Zona Sul', true),
  (gen_random_uuid()::text, 'Laranjeiras', 'Rio de Janeiro', 'RJ', 'laranjeiras-rio-de-janeiro', -22.9368, -43.1866, 'Zona Sul', true),
  (gen_random_uuid()::text, 'Catete', 'Rio de Janeiro', 'RJ', 'catete-rio-de-janeiro', -22.9258, -43.1770, 'Zona Sul', true),
  (gen_random_uuid()::text, 'Humaitá', 'Rio de Janeiro', 'RJ', 'humaita-rio-de-janeiro', -22.9555, -43.1990, 'Zona Sul', true),
  (gen_random_uuid()::text, 'Urca', 'Rio de Janeiro', 'RJ', 'urca-rio-de-janeiro', -22.9505, -43.1655, 'Zona Sul', true),
  (gen_random_uuid()::text, 'Ipanema', 'Rio de Janeiro', 'RJ', 'ipanema-rio-de-janeiro', -22.9838, -43.2045, 'Zona Sul', true),
  (gen_random_uuid()::text, 'Lagoa', 'Rio de Janeiro', 'RJ', 'lagoa-rio-de-janeiro', -22.9715, -43.2058, 'Zona Sul', true),
  (gen_random_uuid()::text, 'Jardim Botânico', 'Rio de Janeiro', 'RJ', 'jardim-botanico-rio-de-janeiro', -22.9654, -43.2209, 'Zona Sul', true),
  (gen_random_uuid()::text, 'Gávea', 'Rio de Janeiro', 'RJ', 'gavea-rio-de-janeiro', -22.9789, -43.2312, 'Zona Sul', true),
  (gen_random_uuid()::text, 'São Conrado', 'Rio de Janeiro', 'RJ', 'sao-conrado-rio-de-janeiro', -22.9988, -43.2618, 'Zona Sul', true),
  (gen_random_uuid()::text, 'Santa Teresa', 'Rio de Janeiro', 'RJ', 'santa-teresa-rio-de-janeiro', -22.9205, -43.1885, 'Centro', true),
  (gen_random_uuid()::text, 'Maracanã', 'Rio de Janeiro', 'RJ', 'maracana-rio-de-janeiro', -22.9124, -43.2302, 'Zona Norte', true),
  (gen_random_uuid()::text, 'Andaraí', 'Rio de Janeiro', 'RJ', 'andarai-rio-de-janeiro', -22.9263, -43.2493, 'Zona Norte', true),
  (gen_random_uuid()::text, 'Grajaú', 'Rio de Janeiro', 'RJ', 'grajau-rio-de-janeiro', -22.9220, -43.2620, 'Zona Norte', true),
  (gen_random_uuid()::text, 'Engenho Novo', 'Rio de Janeiro', 'RJ', 'engenho-novo-rio-de-janeiro', -22.9050, -43.2680, 'Zona Norte', true),
  (gen_random_uuid()::text, 'Cachambi', 'Rio de Janeiro', 'RJ', 'cachambi-rio-de-janeiro', -22.8908, -43.2774, 'Zona Norte', true),
  (gen_random_uuid()::text, 'Del Castilho', 'Rio de Janeiro', 'RJ', 'del-castilho-rio-de-janeiro', -22.8794, -43.2717, 'Zona Norte', true),
  (gen_random_uuid()::text, 'Ramos', 'Rio de Janeiro', 'RJ', 'ramos-rio-de-janeiro', -22.8526, -43.2556, 'Zona Norte', true),
  (gen_random_uuid()::text, 'Olaria', 'Rio de Janeiro', 'RJ', 'olaria-rio-de-janeiro', -22.8468, -43.2652, 'Zona Norte', true),
  (gen_random_uuid()::text, 'Vila da Penha', 'Rio de Janeiro', 'RJ', 'vila-da-penha-rio-de-janeiro', -22.8410, -43.3100, 'Zona Norte', true),
  (gen_random_uuid()::text, 'Irajá', 'Rio de Janeiro', 'RJ', 'iraja-rio-de-janeiro', -22.8297, -43.3285, 'Zona Norte', true),
  (gen_random_uuid()::text, 'Pavuna', 'Rio de Janeiro', 'RJ', 'pavuna-rio-de-janeiro', -22.8090, -43.3640, 'Zona Norte', true),
  (gen_random_uuid()::text, 'Freguesia', 'Rio de Janeiro', 'RJ', 'freguesia-rio-de-janeiro', -22.9395, -43.3412, 'Zona Oeste', true),
  (gen_random_uuid()::text, 'Taquara', 'Rio de Janeiro', 'RJ', 'taquara-rio-de-janeiro', -22.9220, -43.3720, 'Zona Oeste', true),
  (gen_random_uuid()::text, 'Pechincha', 'Rio de Janeiro', 'RJ', 'pechincha-rio-de-janeiro', -22.9310, -43.3560, 'Zona Oeste', true),
  (gen_random_uuid()::text, 'Vargem Grande', 'Rio de Janeiro', 'RJ', 'vargem-grande-rio-de-janeiro', -22.9870, -43.4950, 'Zona Oeste', true),
  (gen_random_uuid()::text, 'Realengo', 'Rio de Janeiro', 'RJ', 'realengo-rio-de-janeiro', -22.8810, -43.4320, 'Zona Oeste', true),
  (gen_random_uuid()::text, 'Santa Cruz', 'Rio de Janeiro', 'RJ', 'santa-cruz-rio-de-janeiro', -22.9190, -43.6840, 'Zona Oeste', true),
  (gen_random_uuid()::text, 'Guaratiba', 'Rio de Janeiro', 'RJ', 'guaratiba-rio-de-janeiro', -23.0530, -43.5880, 'Zona Oeste', true)
ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
-- 5) Avaliações de demonstração: texto coerente com a nota e data de cada contratação (sem o mesmo autor duas vezes no mesmo dia).
UPDATE "reviews" r SET
  "comment" = CASE
    WHEN r."rating" >= 5 THEN (ARRAY['Atendimento atencioso do começo ao fim, tudo chegou no horário.', 'Recomendo, os convidados elogiaram bastante.', 'Superou o que foi combinado na proposta. Contrataria de novo.'])[1 + abs(hashtext(r."id")) % 3]
    WHEN r."rating" = 4 THEN (ARRAY['Entregaram o que foi combinado. Só a montagem atrasou um pouco.', 'Boa comunicação pelo WhatsApp e equipe educada no dia.', 'Serviço bom, com pequenos ajustes de horário no dia.'])[1 + abs(hashtext(r."id")) % 3]
    ELSE (ARRAY['Serviço correto, mas a montagem atrasou e faltou um item combinado.', 'Atendeu o básico. A comunicação antes da festa podia ser mais rápida.'])[1 + abs(hashtext(r."id")) % 2]
  END,
  "created_at" = COALESCE((SELECT (e."date" + 2)::timestamptz FROM "bookings" b JOIN "events" e ON e."id" = b."event_id" WHERE b."id" = r."booking_id"), r."created_at")
FROM "providers" p
WHERE p."id" = r."provider_id" AND p."is_demo";
