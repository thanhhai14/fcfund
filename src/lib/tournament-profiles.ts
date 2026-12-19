import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { avatars, memberProfiles, members } from "@/db/schema";
import { squadNickname, withTournamentIdentities, type Tournament } from "./tournament";

export async function tournamentView(state: Tournament, clubId: string, query: Pick<typeof db, "select"> = db) {
  const ids = new Set(state.roster.map(p => p.id));
  // A replaced player can still appear in the original draw.
  for (const team of [...state.teams, ...state.draw]) {
    for (const player of team.players) ids.add(player.id);
  }
  const rows = ids.size ? await query
    .select({ id: members.id, name: members.fullName, shirt: memberProfiles.shirtNumber,
      nickname: memberProfiles.nickname, avatar: avatars.updatedAt })
    .from(members)
    .leftJoin(memberProfiles, eq(memberProfiles.memberId, members.id))
    .leftJoin(avatars, and(eq(avatars.memberId, members.id), eq(avatars.clubId, clubId)))
    .where(and(eq(members.clubId, clubId), inArray(members.id, [...ids]))) : [];
  const profiles = new Map(rows.map(p => [p.id, { name: p.name, avatar: p.avatar?.getTime() ?? null }]));
  return {
    t: withTournamentIdentities(state, profiles),
    squadProfiles: Object.fromEntries(rows.map(p => [p.id, { shirt: p.shirt, nickname: squadNickname(p.name, p.nickname) }])),
  };
}
