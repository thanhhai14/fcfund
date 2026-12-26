import { and, asc, eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { avatars, members, memberProfiles, memberDefaultSeeds } from "@/db/schema";
import { requirePermission } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/constants";
import { todayInTimezone } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { CreateCup } from "../setup";

export const metadata = { title: "Tạo giải đấu" };

export default async function NewCup() {
  const user = await requirePermission(PERMISSIONS.TOURNAMENTS_MANAGE);
  await requirePermission(PERMISSIONS.TOURNAMENTS_VIEW);
  const rows = await db
    .select({
      id: members.id,
      name: members.fullName,
      tier: memberDefaultSeeds.seedTier,
      positions: memberProfiles.desiredPositions,
      avatar: avatars.updatedAt,
    })
    .from(members)
    .leftJoin(memberDefaultSeeds, eq(memberDefaultSeeds.memberId, members.id))
    .leftJoin(memberProfiles, eq(memberProfiles.memberId, members.id))
    .leftJoin(avatars, eq(avatars.memberId, members.id))
    .where(and(eq(members.clubId, user.clubId), eq(members.status, "ACTIVE")))
    .orderBy(asc(members.fullName));
  return (
    <>
      <PageHeader
        title="Tạo giải đấu"
        eyebrow="Giải nội bộ"
        action={
          <Link className="button secondary" href="/tournaments">
            Quay lại
          </Link>
        }
      />
      <CreateCup
        today={todayInTimezone()}
        players={rows.map((p) => ({
          id: p.id,
          name: p.name,
          tier: p.tier ?? "",
          avatar: p.avatar?.getTime() ?? null,
          keeper: p.positions?.includes("GOALKEEPER") ?? false,
        }))}
      />
    </>
  );
}
