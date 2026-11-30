ALTER TABLE "acb_email_imports" ADD COLUMN "source" varchar(20) DEFAULT 'ACB_EMAIL' NOT NULL;--> statement-breakpoint
ALTER TABLE "acb_email_settings" ADD COLUMN "email_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "acb_email_settings" ADD COLUMN "ios_activated_at" timestamp with time zone;