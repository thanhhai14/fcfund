import "server-only";
import { and, desc, eq, gte, isNull, lte, ne, or, sum } from "drizzle-orm";
import { db } from "@/db";
import { avatars, chargeTypes, matches, memberCharges as charges, memberMatchStats as stats, members } from "@/db/schema";
import { monthlyAwards } from "./monthly-awards";

export async function awardData(clubId: string, start: string, end: string, publicView = false) {
  const identity = { id: members.id, name: members.fullName, avatar: avatars.updatedAt };
  const portrait = and(eq(avatars.memberId, members.id), eq(avatars.clubId, clubId), publicView ? eq(members.status, "ACTIVE") : undefined);
  const visible = and(eq(matches.clubId, clubId), isNull(matches.hiddenAt), isNull(matches.deletedAt),
    gte(matches.playedOn, start), lte(matches.playedOn, end));
  const recorded = and(eq(stats.clubId, clubId), eq(stats.source, "RECORDED"), ne(stats.result, "UNRANKED"));
  const [rows, penalties] = await Promise.all([
    db.select({ ...identity, matchId: stats.matchId, placement: stats.placement, score: stats.placementScore, result: stats.result })
      .from(stats).innerJoin(matches, eq(matches.id, stats.matchId))
      .innerJoin(members, and(eq(members.id, stats.memberId), eq(members.clubId, clubId)))
      .leftJoin(avatars, portrait).where(and(visible, recorded))
      .orderBy(desc(stats.playedOn), desc(matches.createdAt), desc(stats.matchId)),
    // Never select amounts, payment status, notes or account information.
    db.select({ ...identity, typeId: chargeTypes.id, icon: chargeTypes.iconName, color: chargeTypes.color,
      quantity: sum(charges.quantity).mapWith(Number) })
      .from(charges)
      .innerJoin(members, and(eq(members.id, charges.memberId), eq(members.clubId, clubId)))
      .innerJoin(chargeTypes, and(eq(chargeTypes.id, charges.chargeTypeId), eq(chargeTypes.clubId, clubId)))
      .leftJoin(avatars, portrait)
      .leftJoin(matches, eq(matches.id, charges.matchId))
      .leftJoin(stats, and(eq(stats.matchId, matches.id), eq(stats.memberId, charges.memberId)))
      .where(and(eq(charges.clubId, clubId), isNull(charges.deletedAt), isNull(charges.assignmentId),
        eq(charges.isLossPenaltySnapshot, true), or(
          and(eq(charges.source, "MANUAL"), isNull(charges.matchId), gte(charges.chargeDate, start), lte(charges.chargeDate, end)),
          and(eq(charges.source, "MATCH"), visible, recorded))))
      .groupBy(members.id, members.fullName, avatars.updatedAt, chargeTypes.id, chargeTypes.iconName, chargeTypes.color)
      .orderBy(chargeTypes.id),
  ]);
  return { board: monthlyAwards(rows, penalties), matchesPlayed: new Set(rows.map(row => row.matchId)).size };
}
