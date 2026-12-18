CREATE TABLE "tournament_links" (
	"code" varchar(3) PRIMARY KEY NOT NULL,
	"tournament_id" uuid,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_by" uuid,
	CONSTRAINT "tournament_links_tournament_id_unique" UNIQUE("tournament_id")
);
--> statement-breakpoint
ALTER TABLE "tournament_links" ADD CONSTRAINT "tournament_links_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tournament_links" ADD CONSTRAINT "tournament_links_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;