CREATE TYPE "public"."contribution_status" AS ENUM('DECLARED', 'CONFIRMED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."rsvp_status" AS ENUM('PENDING', 'YES', 'NO');--> statement-breakpoint
CREATE TYPE "public"."site_status" AS ENUM('DRAFT', 'PUBLISHED');--> statement-breakpoint
CREATE TABLE "event_gifts" (
	"id" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"amount" integer,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_guests" (
	"id" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"token" text NOT NULL,
	"name" text NOT NULL,
	"group_name" text,
	"max_companions" integer DEFAULT 0 NOT NULL,
	"rsvp" "rsvp_status" DEFAULT 'PENDING' NOT NULL,
	"companions" integer DEFAULT 0 NOT NULL,
	"companion_names" text,
	"message" text,
	"opened_at" timestamp with time zone,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_guests_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "event_site_media" (
	"id" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"content_type" text NOT NULL,
	"bytes" "bytea" NOT NULL,
	"size" integer NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_sites" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"event_id" text,
	"status" "site_status" DEFAULT 'DRAFT' NOT NULL,
	"title" text NOT NULL,
	"hosts" text,
	"story" text,
	"date" date,
	"time" text,
	"venue_name" text,
	"venue_address" text,
	"dress_code" text,
	"theme" text DEFAULT 'pitanga' NOT NULL,
	"rsvp_deadline" date,
	"gifts_enabled" boolean DEFAULT true NOT NULL,
	"gifts_intro" text,
	"pix_key" text,
	"pix_name" text,
	"pix_city" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gift_contributions" (
	"id" text PRIMARY KEY NOT NULL,
	"site_id" text NOT NULL,
	"gift_id" text,
	"guest_id" text,
	"guest_name" text NOT NULL,
	"amount" integer NOT NULL,
	"message" text,
	"status" "contribution_status" DEFAULT 'DECLARED' NOT NULL,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "provider_admin_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"provider_id" text NOT NULL,
	"author_id" text,
	"from_admin" boolean NOT NULL,
	"body" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "provider_coverage" (
	"provider_id" text NOT NULL,
	"ibge_code" text NOT NULL,
	"city" text NOT NULL,
	"uf" text NOT NULL,
	CONSTRAINT "provider_coverage_provider_id_ibge_code_pk" PRIMARY KEY("provider_id","ibge_code")
);
--> statement-breakpoint
ALTER TABLE "providers" ADD COLUMN "cep" text;--> statement-breakpoint
ALTER TABLE "providers" ADD COLUMN "address_number" text;--> statement-breakpoint
ALTER TABLE "providers" ADD COLUMN "address_complement" text;--> statement-breakpoint
ALTER TABLE "event_gifts" ADD CONSTRAINT "event_gifts_site_id_event_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."event_sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_guests" ADD CONSTRAINT "event_guests_site_id_event_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."event_sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_site_media" ADD CONSTRAINT "event_site_media_site_id_event_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."event_sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_sites" ADD CONSTRAINT "event_sites_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_sites" ADD CONSTRAINT "event_sites_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_contributions" ADD CONSTRAINT "gift_contributions_site_id_event_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."event_sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_contributions" ADD CONSTRAINT "gift_contributions_gift_id_event_gifts_id_fk" FOREIGN KEY ("gift_id") REFERENCES "public"."event_gifts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_contributions" ADD CONSTRAINT "gift_contributions_guest_id_event_guests_id_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."event_guests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_admin_messages" ADD CONSTRAINT "provider_admin_messages_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_admin_messages" ADD CONSTRAINT "provider_admin_messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_coverage" ADD CONSTRAINT "provider_coverage_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_gifts_site_idx" ON "event_gifts" USING btree ("site_id");--> statement-breakpoint
CREATE INDEX "event_guests_site_idx" ON "event_guests" USING btree ("site_id");--> statement-breakpoint
CREATE INDEX "event_site_media_site_idx" ON "event_site_media" USING btree ("site_id","sort_order");--> statement-breakpoint
CREATE INDEX "event_sites_owner_idx" ON "event_sites" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "gift_contributions_site_idx" ON "gift_contributions" USING btree ("site_id","status");--> statement-breakpoint
CREATE INDEX "provider_admin_messages_provider_idx" ON "provider_admin_messages" USING btree ("provider_id","created_at");--> statement-breakpoint
CREATE INDEX "provider_coverage_city_idx" ON "provider_coverage" USING btree ("ibge_code");