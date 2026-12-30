CREATE TABLE seed_polls (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 club_id uuid NOT NULL REFERENCES clubs(id),
 created_by uuid NOT NULL REFERENCES users(id),
 title text NOT NULL,
 instructions text NOT NULL DEFAULT '',
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL,
 closed_at timestamptz,
 closed_by uuid REFERENCES users(id),
 cancel_reason text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (ends_at > starts_at),
 CHECK (cancel_reason IS NULL OR closed_at IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX seed_polls_one_pending ON seed_polls(club_id) WHERE closed_at IS NULL;
--> statement-breakpoint
CREATE TABLE seed_poll_members (
 poll_id uuid NOT NULL REFERENCES seed_polls(id),
 member_id uuid NOT NULL REFERENCES members(id),
 name text NOT NULL,
 goalkeeper boolean NOT NULL,
 previous_tier member_seed_tier,
 result jsonb,
 PRIMARY KEY(poll_id,member_id)
);
--> statement-breakpoint
CREATE TABLE seed_poll_ballots (
 poll_id uuid NOT NULL,
 voter_id uuid NOT NULL,
 revision integer NOT NULL DEFAULT 1,
 submitted_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(poll_id,voter_id),
 FOREIGN KEY(poll_id,voter_id) REFERENCES seed_poll_members(poll_id,member_id)
);
--> statement-breakpoint
CREATE TABLE seed_poll_ratings (
 poll_id uuid NOT NULL,
 voter_id uuid NOT NULL,
 member_id uuid NOT NULL,
 tier integer NOT NULL CHECK(tier BETWEEN 0 AND 7),
 PRIMARY KEY(poll_id,voter_id,member_id),
 FOREIGN KEY(poll_id,voter_id) REFERENCES seed_poll_ballots(poll_id,voter_id),
 FOREIGN KEY(poll_id,member_id) REFERENCES seed_poll_members(poll_id,member_id)
);
--> statement-breakpoint
ALTER TABLE member_default_seeds ADD COLUMN source_poll_id uuid REFERENCES seed_polls(id);
