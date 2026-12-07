CREATE TABLE "member_default_seeds" (
	"member_id" uuid PRIMARY KEY NOT NULL,
	"seed_tier" "member_seed_tier",
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_default_seeds_active_tier" CHECK ("member_default_seeds"."seed_tier" IS NULL OR "member_default_seeds"."seed_tier" <> 'GOALKEEPER')
);
--> statement-breakpoint
ALTER TABLE "member_default_seeds" ADD CONSTRAINT "member_default_seeds_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_default_seeds" ADD CONSTRAINT "member_default_seeds_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;