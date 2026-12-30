ALTER TABLE "acb_email_imports"
  ADD COLUMN "account_suffix" varchar(4),
  ADD COLUMN "reviewed_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  ADD COLUMN "reviewed_at" timestamptz,
  ADD COLUMN "linked_manual" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
CREATE UNIQUE INDEX "bank_manual_link_unique" ON "acb_email_imports" ("transaction_id") WHERE "linked_manual";
