"use server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { members, seedPollBallots, seedPollMembers, seedPollRatings, seedPolls, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ballotInput, ballotIssue, type BallotInput } from "@/lib/seed-poll-ballot";

export async function saveBallot(raw: BallotInput) {
  const actor = await requireUser();
  const parsed = ballotInput.safeParse(raw);
  const voterId = actor.memberId;
  if (!voterId || !parsed.success) return { error: "Phiếu hoặc tài khoản không hợp lệ." };
  const { pollId, choices, submit, revision } = parsed.data;
  const result = await db.transaction(async tx => {
    const [poll] = await tx.select({ id:seedPolls.id }).from(seedPolls)
      .where(and(eq(seedPolls.id,pollId),eq(seedPolls.clubId,actor.clubId),isNull(seedPolls.closedAt))).for("update");
    if (!poll) return { error: "Đợt bình chọn không còn mở." };
    const [member] = await tx.select({ id:members.id }).from(members).innerJoin(users,eq(users.memberId,members.id))
      .where(and(eq(members.id,voterId),eq(members.status,"ACTIVE"),eq(members.clubId,actor.clubId),
        eq(users.id,actor.id),eq(users.clubId,actor.clubId),eq(users.isActive,true))).for("share");
    const roster = (await tx.select({id:seedPollMembers.memberId}).from(seedPollMembers)
      .where(eq(seedPollMembers.pollId,pollId))).map(r => r.id);
    if (!member || !roster.includes(voterId)) return { error: "Bạn không thuộc danh sách bình chọn." };
    const [saved] = await tx.select().from(seedPollBallots)
      .where(and(eq(seedPollBallots.pollId,pollId),eq(seedPollBallots.voterId,voterId)));
    const error = ballotIssue(parsed.data,roster,saved);
    if (error) return { error };
    const [open] = await tx.select({ id:seedPolls.id }).from(seedPolls).where(and(eq(seedPolls.id,pollId),
      sql`clock_timestamp() >= ${seedPolls.startsAt} and clock_timestamp() < ${seedPolls.endsAt}`));
    if (!open) return { error: "Chưa đến giờ hoặc đã hết hạn bình chọn." };
    const change = { revision: revision+1, updatedAt: new Date(), submittedAt: submit ? new Date() : null };
    await tx.insert(seedPollBallots).values({pollId,voterId,...change}).onConflictDoUpdate({
      target:[seedPollBallots.pollId,seedPollBallots.voterId], set:change });
    // Replace only this voter's unsubmitted choices inside the same transaction.
    await tx.delete(seedPollRatings).where(and(eq(seedPollRatings.pollId,pollId),eq(seedPollRatings.voterId,voterId)));
    const ratings = Object.entries(choices).map(([memberId,tier]) => ({pollId,voterId,memberId,tier}));
    if (ratings.length) await tx.insert(seedPollRatings).values(ratings);
    return { revision: change.revision };
  });
  if (submit && result.revision) {
    revalidatePath("/seed-vote/"+pollId);
    revalidatePath("/members/seed-defaults");
  }
  return result;
}
