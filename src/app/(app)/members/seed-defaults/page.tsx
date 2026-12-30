import { and, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { MemberDefaultSeedsTable } from "@/components/member-default-seeds-table";
import { db } from "@/db";
import { avatars, matches, matchParticipants, memberDefaultSeeds, memberProfiles, members, users } from "@/db/schema";
import { PollPanel } from "./poll-panel";
import { Icon } from "@/components/icon";
import { seedEditingLocked } from "@/lib/seed-polls";
import { requireUser } from "@/lib/auth";
import { canManageDefaultSeeds } from "@/lib/permissions";
import { ACTIVE_SEED_TIERS, isActiveSeedTier } from "@/lib/seed-tier";
import { todayInTimezone } from "@/lib/format";
import { saveMemberDefaultSeeds } from "./actions";

export const metadata = { title: "Seed mặc định" };

export default async function DefaultSeedsPage({searchParams}: {searchParams: Promise<{tab?: string}>}) {
  const user = await requireUser();
  if (!(await canManageDefaultSeeds(user.role))) redirect("/members");

  const voting = (await searchParams).tab === "polls";
  const header = <>
    <PageHeader eyebrow="Thành viên" title="Hạt giống"
      description="Chỉnh Seed trong trận không thay đổi Hạt giống mặc định."
      action={<Link href="/members" className="button secondary"><Icon name="list" /> Danh sách</Link>} />
    <nav className="poll-tabs" aria-label="Hạt giống">
      <Link aria-current={!voting ? "page" : undefined} href="/members/seed-defaults"><Icon name="star" /> Hạt giống</Link>
      <Link aria-current={voting ? "page" : undefined} href="/members/seed-defaults?tab=polls"><Icon name="calendar-check" /> Bình chọn</Link>
    </nav>
  </>;
  if (voting) {
    const roster = await db.select({ id: members.id, name: members.fullName, avatar: avatars.updatedAt,
      positions: memberProfiles.desiredPositions, account: users.id }).from(members)
      .leftJoin(memberProfiles,eq(memberProfiles.memberId,members.id))
      .leftJoin(avatars,eq(avatars.memberId,members.id))
      .leftJoin(users,and(eq(users.memberId,members.id),eq(users.clubId,user.clubId),eq(users.isActive,true)))
      .where(and(eq(members.clubId,user.clubId),eq(members.status,"ACTIVE"))).orderBy(members.fullName);
    return <>{header}<PollPanel clubId={user.clubId} rows={roster.map(r => ({
      name:r.name, id:r.id, linked:!!r.account, goalkeeper:r.positions?.includes("GOALKEEPER") ?? false,
      avatarVersion:r.avatar?.getTime() ?? null,
    }))} /></>;
  }
  const locked = await seedEditingLocked(db,user.clubId);
  const rows = await db.select({
    id: members.id, name: members.fullName, avatarAt: avatars.updatedAt, seedTier: memberDefaultSeeds.seedTier,
    updatedAt: memberDefaultSeeds.updatedAt, updatedBy: users.displayName, poll: memberDefaultSeeds.sourcePollId,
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
      suggestedOn: suggestion?.playedOn ?? null, updatedAt: row.updatedAt?.toISOString() ?? null, updatedBy: row.poll ? "Bình chọn" : row.updatedBy };
  });

  return <>
    {header}
    <MemberDefaultSeedsTable rows={tableRows} action={saveMemberDefaultSeeds} locked={locked} />
  </>;
}
