CREATE TABLE "tournaments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"club_id" uuid NOT NULL,
	"title" varchar(120) NOT NULL,
	"starts_on" date NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"state" jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tournament_club_date_idx" ON "tournaments" USING btree ("club_id","starts_on");
--> statement-breakpoint
INSERT INTO permissions ("key", name, description) VALUES
  ('tournaments.view', 'Xem giải đấu', 'Xem đội hình, kết quả và thống kê giải nội bộ'),
  ('tournaments.manage', 'Tổ chức giải đấu', 'Quản lý danh sách, bốc thăm và ghi kết quả giải');
--> statement-breakpoint
INSERT INTO role_permissions (role, permission_key, allowed)
SELECT role, permission, permission = 'tournaments.view' OR role IN ('ADMIN','ORGANIZER')
FROM unnest(enum_range(NULL::user_role)) AS roles(role)
CROSS JOIN (VALUES ('tournaments.view'), ('tournaments.manage')) AS p(permission);
