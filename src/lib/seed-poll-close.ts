import "server-only";
import { and, asc, eq, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { activityLogs, memberDefaultSeeds, members, seedPollBallots, seedPollMembers, seedPollRatings, seedPolls } from "@/db/schema";
import { lockPollClub, type PollTx } from "./seed-polls";
import { ACTIVE_SEED_TIERS } from "./seed-tier";
import { scoreSeed } from "./seed-poll-score";
import { seedPollPolicy } from "./seed-poll-policy";

export async function finishPoll(tx: PollTx, clubId: string, pollId: string, actorId?:string) {
  await lockPollClub(tx,clubId);
  const [poll]=await tx.select().from(seedPolls).where(and(eq(seedPolls.clubId,clubId),eq(seedPolls.id,pollId),
    isNull(seedPolls.closedAt),sql`${seedPolls.startsAt} <= clock_timestamp()`,
    actorId ? undefined : sql`${seedPolls.endsAt} <= clock_timestamp()`)).for("update");
  if (!poll) return {ok:false,message:"Chưa đến giờ hoặc đợt đã đóng."};
  const policy=seedPollPolicy;
  const roster=await tx.select({memberId:members.id,status:members.status,previous:memberDefaultSeeds.seedTier,
    revision:memberDefaultSeeds.updatedAt}).from(seedPollMembers)
    .innerJoin(members,eq(members.id,seedPollMembers.memberId))
    .leftJoin(memberDefaultSeeds,eq(memberDefaultSeeds.memberId,members.id))
    .where(and(eq(seedPollMembers.pollId,pollId),eq(members.clubId,clubId)))
    .orderBy(asc(members.id)).for("update",{of:members});
  const votes=await tx.select({voterId:seedPollRatings.voterId,memberId:seedPollRatings.memberId,tier:seedPollRatings.tier})
    .from(seedPollRatings).innerJoin(seedPollBallots,and(eq(seedPollRatings.pollId,seedPollBallots.pollId),
      eq(seedPollRatings.voterId,seedPollBallots.voterId)))
    .where(and(eq(seedPollRatings.pollId,pollId),isNotNull(seedPollBallots.submittedAt)));
  const closedAt=new Date();
  let applied=0;
  for(const member of roster) {
    const {memberId}=member;
    const score=scoreSeed(memberId,votes.filter(v=>v.memberId===memberId));
    const reason=member.status!=="ACTIVE"?"Ngừng hoạt động":!score.tier?"Không đủ phiếu":null;
    await tx.update(seedPollMembers).set({ result:{ ...score,reason,previous:member.previous } })
      .where(and(eq(seedPollMembers.pollId,pollId),eq(seedPollMembers.memberId,memberId)));
    if(reason || !score.tier) continue;
    const seedTier=ACTIVE_SEED_TIERS[score.tier-1];
    const values={seedTier,sourcePollId:pollId,updatedBy:null,
      updatedAt:new Date(Math.max(closedAt.getTime(),(member.revision?.getTime()??0)+1))};
    await tx.insert(memberDefaultSeeds).values({memberId,...values}).onConflictDoUpdate({
      target:memberDefaultSeeds.memberId,set:values });
    await tx.insert(activityLogs).values({clubId,actorId,entityType:"member_default_seed",entityId:memberId,
      action:member.revision?"UPDATE":"CREATE",message:"Cập nhật Hạt giống từ bình chọn",
      beforeData:{seedTier:member.previous},afterData:{seedTier,pollId}});
    applied++;
  }
  await tx.update(seedPolls).set({closedAt,closedBy:actorId,updatedAt:closedAt}).where(eq(seedPolls.id,pollId));
  await tx.insert(activityLogs).values({clubId,actorId,entityType:"seed_poll",entityId:pollId,
    action:"UPDATE",message:"Tổng kết bình chọn Hạt giống",afterData:{applied,closedAt,policy}});
  return {ok:true,message:"Đã cập nhật Hạt giống cho "+applied+" thành viên."};
}

export async function finishOverdue(clubId:string) {
  const [due]=await db.select({id:seedPolls.id}).from(seedPolls).where(and(eq(seedPolls.clubId,clubId),
    isNull(seedPolls.closedAt),lte(seedPolls.endsAt,sql`clock_timestamp()`)));
  if(due) return db.transaction(tx=>finishPoll(tx,clubId,due.id));
}
