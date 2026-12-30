ALTER TABLE "acb_email_settings"
  ADD COLUMN "receipt_channel" varchar(16) NOT NULL DEFAULT 'NOTIFICATION',
  ADD COLUMN "direct_key_hash" text UNIQUE;
--> statement-breakpoint
ALTER TABLE "acb_email_imports" ADD COLUMN "bank_code" varchar(24);
