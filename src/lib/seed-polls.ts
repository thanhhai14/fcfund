import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { clubs, seedPolls } from "@/db/schema";

export type PollTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function lockPollClub(tx: PollTx, clubId: string) {
  const [club] = await tx.select({ timezone: clubs.timezone }).from(clubs)
    .where(eq(clubs.id, clubId)).for("update");
  if (!club) throw Error("Không tìm thấy đội bóng.");
  return club;
}

export async function seedEditingLocked(tx: Pick<typeof db, "select">, clubId: string) {
  const [active] = await tx.select({ id: seedPolls.id }).from(seedPolls)
    .where(and(eq(seedPolls.clubId, clubId), isNull(seedPolls.closedAt),
      sql`${seedPolls.startsAt} <= clock_timestamp()`)).limit(1);
  return !!active;
}
