ALTER TABLE "locations" ADD COLUMN "curated" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "locations" ADD COLUMN "ibge_code" text;--> statement-breakpoint
ALTER TABLE "locations" ADD COLUMN "precision" text DEFAULT 'NEIGHBORHOOD' NOT NULL;