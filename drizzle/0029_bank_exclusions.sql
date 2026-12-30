ALTER TABLE "acb_email_settings" ADD COLUMN "exclusion_rules" jsonb NOT NULL DEFAULT '[{"operator":"prefix","text":"HB LUONG THANG","enabled":true}]'::jsonb;
