import type { Sql, TransactionSql } from "postgres";

type PreviousLineupRow = {
  played_on: string;
  version_id: string | null;
  member_id: string | null;
  team_id: string | null;
};

/** The web action and read-only CLI use the same query for the immediate predecessor. */
export async function getPreviousTeamLineup(query: Sql | TransactionSql, clubId: string, matchId: string) {
  const rows = await query<PreviousLineupRow[]>`
    WITH previous_match AS (
      SELECT previous.id, previous.played_on
      FROM matches target
      JOIN matches previous ON previous.club_id = target.club_id
       AND (previous.played_on, previous.created_at, previous.id) < (target.played_on, target.created_at, target.id)
      WHERE target.id = ${matchId} AND target.club_id = ${clubId}
        AND previous.deleted_at IS NULL AND previous.hidden_at IS NULL
      ORDER BY previous.played_on DESC, previous.created_at DESC, previous.id DESC
      LIMIT 1
    )
    SELECT previous.played_on::text AS played_on, confirmed.id AS version_id, player.member_id, player.team_id
    FROM previous_match previous
    LEFT JOIN LATERAL (
      SELECT version.id FROM match_team_versions version
      WHERE version.match_id = previous.id AND version.status = 'CONFIRMED'
      ORDER BY version.version DESC
      LIMIT 1
    ) confirmed ON true
    LEFT JOIN match_team_members player ON player.version_id = confirmed.id AND player.member_id IS NOT NULL
  `;
  const first = rows[0];
  return {
    playedOn: first?.played_on ?? null,
    confirmed: Boolean(first?.version_id),
    teamsByMember: new Map(rows.flatMap((row) => row.member_id && row.team_id ? [[row.member_id, row.team_id] as const] : [])),
  };
}
