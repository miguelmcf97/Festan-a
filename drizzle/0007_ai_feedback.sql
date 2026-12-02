ALTER TABLE "ai_messages" ADD COLUMN "feedback" integer;--> statement-breakpoint
ALTER TABLE "ai_messages" ADD COLUMN "feedback_note" text;--> statement-breakpoint
ALTER TABLE "ai_messages" ADD COLUMN "feedback_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ai_messages" ADD COLUMN "prompt_version" text;