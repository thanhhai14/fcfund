import { and, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { MemberDefaultSeedsTable } from "@/components/member-default-seeds-table";
import { db } from "@/db";
import { avatars, matches, matchParticipants, memberDefaultSeeds, members, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { canManageDefaultSeeds } from "@/lib/permissions";
import { ACTIVE_SEED_TIERS, isActiveSeedTier } from "@/lib/seed-tier";
import { todayInTimezone } from "@/lib/format";
import { saveMemberDefaultSeeds } from "./actions";

export const metadata = { title: "Seed mặc định" };

export default async function DefaultSeedsPage() {
  const user = await requireUser();
  if (!(await canManageDefaultSeeds(user.role))) redirect("/members");

  const rows = await db.select({
    id: members.id, name: members.fullName, avatarAt: avatars.updatedAt, seedTier: memberDefaultSeeds.seedTier,
    updatedAt: memberDefaultSeeds.updatedAt, updatedBy: users.displayName,
  }).from(members)
    .leftJoin(avatars, eq(avatars.memberId, members.id))
    .leftJoin(memberDefaultSeeds, eq(memberDefaultSeeds.memberId, members.id))
    .leftJoin(users, eq(users.id, memberDefaultSeeds.updatedBy))
    .where(and(eq(members.clubId, user.clubId), eq(members.status, "ACTIVE")));
  const missing = rows.filter((row) => row.updatedAt === null).map((row) => row.id);
  const suggestions = missing.length ? await db.selectDistinctOn([matchParticipants.memberId], {
    id: matchParticipants.memberId, tier: matchParticipants.seedTier, playedOn: matches.playedOn,
  }).from(matchParticipants).innerJoin(matches, eq(matches.id, matchParticipants.matchId))
    .where(and(eq(matches.clubId, user.clubId), isNull(matches.deletedAt), isNull(matches.hiddenAt),
      lte(matches.playedOn, todayInTimezone()), inArray(matchParticipants.memberId, missing),
      inArray(matchParticipants.seedTier, [...ACTIVE_SEED_TIERS])))
    .orderBy(matchParticipants.memberId, desc(matches.playedOn), desc(matches.createdAt),
      sql`${matchParticipants.seedEvaluatedAt} DESC NULLS LAST`, desc(matchParticipants.id)) : [];
  const suggested = new Map(suggestions.map((row) => [row.id, row]));
  const tableRows = rows.map((row) => {
    const suggestion = suggested.get(row.id);
    return { id: row.id, name: row.name, avatarVersion: row.avatarAt?.getTime() ?? null,
      tier: isActiveSeedTier(row.seedTier) ? row.seedTier : null,
      suggestedTier: isActiveSeedTier(suggestion?.tier) ? suggestion.tier : null,
      suggestedOn: suggestion?.playedOn ?? null, updatedAt: row.updatedAt?.toISOString() ?? null, updatedBy: row.updatedBy };
  });

  return <>
    <PageHeader eyebrow="Thành viên" title="Seed mặc định"
      description="Áp dụng khi thành viên vào danh sách trận. Chỉnh Seed trong trận không thay đổi bảng này."
      action={<Link href="/members" className="button secondary">Về Thành viên</Link>} />
    <MemberDefaultSeedsTable rows={tableRows} action={saveMemberDefaultSeeds} />
  </>;
}
