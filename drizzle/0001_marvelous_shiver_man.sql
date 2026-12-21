ALTER TABLE "order_previews" ADD COLUMN "prep_minutes" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "order_previews" ADD COLUMN "delivery_address" jsonb NOT NULL;