import "server-only";

import { and, desc, eq, inArray, isNull, lte, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  avatars, chargeTypes, matches, matchParticipants, matchTeams, matchTeamVersions,
  memberCharges, memberMatchStats as stats, members, tournaments,
} from "@/db/schema";
import { can } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/constants";
import { todayInTimezone } from "@/lib/format";
import { getMatchFormEvents, getMemberCareerStats } from "@/lib/match-form-stats";
import { pairRankings, performanceSummary } from "@/lib/member-performance";
import { tournamentStats } from "@/lib/tournament-stats";
import { schedule } from "@/lib/tournament";

export async function performanceData(clubId: string, memberId: string, mayViewCharges: boolean) {
  const today = todayInTimezone();
  const [canMatch, canTeams, manageTeams, canSeed, manageSeed, canCup] = await Promise.all([
    can(PERMISSIONS.MATCHES_VIEW), can(PERMISSIONS.MATCH_TEAMS_VIEW), can(PERMISSIONS.MATCH_TEAMS_MANAGE),
    can(PERMISSIONS.MATCH_SEED_VIEW), can(PERMISSIONS.MATCH_SEED_MANAGE), can(PERMISSIONS.TOURNAMENTS_VIEW),
  ]);
  const showTeams = canMatch && (canTeams || manageTeams);
  const showSeed = canMatch && (canSeed || manageSeed);
  const visible = and(eq(matches.clubId, clubId), isNull(matches.hiddenAt), isNull(matches.deletedAt));
  const myGames = db.select({ id: stats.matchId }).from(stats)
    .where(and(eq(stats.clubId, clubId), eq(stats.memberId, memberId), eq(stats.source, "RECORDED")));
  const [events, career, ranked, participation, charges, cups] = await Promise.all([
    getMatchFormEvents({ clubId, memberIds: [memberId], playedOn: "9999-12-31" }),
    getMemberCareerStats({ clubId, memberId }),
    showTeams ? db.select({
      matchId: stats.matchId, teamId: matchTeams.id, team: matchTeams.name, memberId: stats.memberId,
      placement: stats.placement, tied: stats.isTied, name: members.fullName, avatar: avatars.updatedAt,
    }).from(stats)
      .innerJoin(matches, eq(matches.id, stats.matchId))
      .innerJoin(matchTeamVersions, and(eq(matchTeamVersions.matchId, matches.id),
        eq(matchTeamVersions.id, stats.teamVersionId), eq(matchTeamVersions.status, "CONFIRMED")))
      .innerJoin(matchTeams, and(eq(matchTeams.id, stats.teamId), eq(matchTeams.versionId, matchTeamVersions.id)))
      .innerJoin(members, and(eq(members.id, stats.memberId), eq(members.clubId, clubId)))
      .leftJoin(avatars, eq(avatars.memberId, members.id))
      .where(and(visible, eq(stats.clubId, clubId), eq(stats.source, "RECORDED"),
        ne(stats.result, "UNRANKED"), inArray(stats.matchId, myGames))) : [],
    canMatch ? db.select({
      id: matches.id, date: matches.playedOn, participant: matchParticipants.id,
      tier: matchParticipants.seedTier,
    }).from(matches)
      .leftJoin(matchParticipants, and(eq(matches.id, matchParticipants.matchId), eq(matchParticipants.memberId, memberId)))
      .where(and(visible, lte(matches.playedOn, today)))
      .orderBy(desc(matches.playedOn), desc(matches.createdAt), desc(matches.id)) : [],
    mayViewCharges && canMatch ? db.select({ name: chargeTypes.name, quantity: memberCharges.quantity })
      .from(memberCharges).innerJoin(matches, eq(matches.id, memberCharges.matchId))
      .innerJoin(chargeTypes, and(eq(chargeTypes.id, memberCharges.chargeTypeId), eq(chargeTypes.clubId, clubId)))
      .where(and(visible, eq(memberCharges.clubId, clubId), eq(memberCharges.memberId, memberId),
        isNull(memberCharges.deletedAt), lte(matches.playedOn, today))) : null,
    canCup ? db.select({ id: tournaments.id, title: tournaments.title, date: tournaments.startsOn, state: tournaments.state })
      .from(tournaments).where(eq(tournaments.clubId, clubId)).orderBy(desc(tournaments.startsOn)) : null,
  ]);

  const personal = ranked.filter(row => row.memberId === memberId);
  const teams = new Map(personal.map(row => [row.matchId, row]));
  const pairs = showTeams ? pairRankings(memberId, ranked.flatMap(row => row.placement === null ? [] :
    [{ ...row, placement: row.placement, avatar: row.avatar?.getTime() ?? null }])) : null;
  const played = participation.filter(row => row.participant);
  const medals = charges?.filter(row => row.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase() === "huan chuong")
    .reduce((sum, row) => sum + row.quantity, 0);
  const tournamentsPlayed = cups?.flatMap(({ state, ...cup }) => {
    if (!state.confirmed || !state.teams.some(team => team.players.some(player => player.id === memberId))) return [];
    const player = tournamentStats(state).find(p => p.id === memberId);
    if (!player) return [];
    const { complete, champion } = schedule(state);
    return [{ ...cup, player, champion: complete && player.teamIndex === champion }];
  });
  return {
    ...performanceSummary(events.get(memberId) ?? [], today), career, teams, pairs, canMatch, medals, tournamentsPlayed,
    attendance: canMatch ? { total: participation.length, count: played.length } : null,
    tiers: showSeed ? played.filter(row => row.tier) : null,
  };
}
