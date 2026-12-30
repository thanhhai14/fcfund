ALTER TABLE "acb_email_settings" ADD COLUMN "notification_key_hash" text UNIQUE;
--> statement-breakpoint
ALTER TABLE "acb_email_settings" ADD COLUMN "legacy_ios_enabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
UPDATE "acb_email_settings" SET "email_enabled" = false;
--> statement-breakpoint
UPDATE "acb_email_settings" s SET "legacy_ios_enabled" = true
FROM "clubs" c WHERE c.id = s.club_id AND c.bank_code = 'ACB' AND c.bank_bin = '970416'
AND regexp_replace(c.bank_account_number, '\s', '', 'g') ~ '^[0-9]+$'
AND regexp_replace(c.bank_account_number, '\s', '', 'g') = regexp_replace(s.account_pattern, '\s', '', 'g');
--> statement-breakpoint
UPDATE "acb_email_settings" SET "mode" = 'OFF', "ios_activated_at" = NULL WHERE NOT "legacy_ios_enabled";
