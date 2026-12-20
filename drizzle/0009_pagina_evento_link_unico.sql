CREATE TYPE "public"."guest_approval" AS ENUM('PENDING', 'APPROVED', 'DECLINED');--> statement-breakpoint
CREATE TABLE "contribution_receipts" (
	"id" text PRIMARY KEY NOT NULL,
	"contribution_id" text NOT NULL,
	"content_type" text NOT NULL,
	"bytes" "bytea" NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contribution_receipts_contribution_id_unique" UNIQUE("contribution_id")
);
--> statement-breakpoint
ALTER TABLE "event_guests" ADD COLUMN "via_link" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "event_guests" ADD COLUMN "approval" "guest_approval" DEFAULT 'PENDING' NOT NULL;--> statement-breakpoint
-- convites já existentes foram cadastrados pelo anfitrião: ficam aprovados
UPDATE "event_guests" SET "approval" = 'APPROVED';--> statement-breakpoint
ALTER TABLE "event_sites" ADD COLUMN "template" text DEFAULT 'classico' NOT NULL;--> statement-breakpoint
ALTER TABLE "event_sites" ADD COLUMN "invite_token" text;--> statement-breakpoint
-- páginas já criadas ganham um link único aleatório (32 caracteres)
UPDATE "event_sites" SET "invite_token" = replace(gen_random_uuid()::text, '-', '') WHERE "invite_token" IS NULL;--> statement-breakpoint
ALTER TABLE "event_sites" ALTER COLUMN "invite_token" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "event_sites" ADD COLUMN "max_companions" integer DEFAULT 4 NOT NULL;--> statement-breakpoint
ALTER TABLE "event_sites" ADD COLUMN "schedule" text;--> statement-breakpoint
ALTER TABLE "event_sites" ADD COLUMN "videos" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "contribution_receipts" ADD CONSTRAINT "contribution_receipts_contribution_id_gift_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."gift_contributions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_sites" ADD CONSTRAINT "event_sites_invite_token_unique" UNIQUE("invite_token");