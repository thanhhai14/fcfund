import "server-only";

import { and, eq, inArray } from "drizzle-orm";
import type { db } from "@/db";
import { memberDefaultSeeds, members } from "@/db/schema";
import { isActiveSeedTier } from "@/lib/seed-tier";

export async function getMemberDefaultSeeds(reader: Pick<typeof db, "select">, clubId: string, memberIds: string[]) {
  const rows = memberIds.length ? await reader.select({ memberId: memberDefaultSeeds.memberId, seedTier: memberDefaultSeeds.seedTier })
    .from(memberDefaultSeeds)
    .innerJoin(members, eq(members.id, memberDefaultSeeds.memberId))
    .where(and(eq(members.clubId, clubId), inArray(members.id, memberIds))) : [];
  return new Map(rows.flatMap((row) => isActiveSeedTier(row.seedTier) ? [[row.memberId, row.seedTier] as const] : []));
}
