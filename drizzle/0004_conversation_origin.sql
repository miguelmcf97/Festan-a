ALTER TABLE "ai_conversations" ADD COLUMN "origin_anon_key" text;--> statement-breakpoint
CREATE INDEX "ai_conv_origin_idx" ON "ai_conversations" USING btree ("origin_anon_key");--> statement-breakpoint
-- Conversas de visitante ainda não transferidas: a origem é a própria chave anônima.
UPDATE "ai_conversations" SET "origin_anon_key" = "anonymous_key" WHERE "anonymous_key" IS NOT NULL AND "origin_anon_key" IS NULL;
--> statement-breakpoint
-- Avaliações de demonstração: a conversa com o fornecedor acontece no chat da Planfest (sem WhatsApp).
UPDATE "reviews" r SET "comment" = 'Respondeu rápido pelo chat da Planfest e a equipe foi educada no dia.'
FROM "providers" p WHERE p."id" = r."provider_id" AND p."is_demo" AND r."comment" = 'Boa comunicação pelo WhatsApp e equipe educada no dia.';
