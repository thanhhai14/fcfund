import { timingSafeEqual } from "node:crypto";
import { and, eq, gte, isNull, lte, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { members, seedPollBallots, seedPollMembers, seedPolls, users, notificationEvents } from "@/db/schema";
import { finishOverdue } from "@/lib/seed-poll-close";
import { notifyUsers } from "@/lib/push-notifications";

const day = 86400000;

export async function POST(request:Request) {
  const key = process.env.CRON_SECRET;
  const actual=Buffer.from(request.headers.get("authorization")??"");
  const expected=Buffer.from("Bearer "+key);
  if(!key || actual.length!==expected.length || !timingSafeEqual(actual,expected))
    return new Response(null,{status:401});
  const rehearsal = process.env.FCFUND_REHEARSAL === "1";
  if(process.env.FCFUND_PRE_CUTOVER==="1" || (rehearsal &&
    (process.env.SEED_POLL_UAT !== "1" || process.env.VAPID_PRIVATE_KEY)))
    return new Response(null,{status:404});

  const now=new Date();
  const active=await db.select().from(seedPolls).where(and(isNull(seedPolls.cancelReason),lte(seedPolls.startsAt,now),
    or(isNull(seedPolls.closedAt),gte(seedPolls.closedAt,new Date(now.getTime()-day)))));
  for(const current of active) {
    if(!current.closedAt && current.endsAt<=now) {
      await finishOverdue(current.clubId);
      revalidatePath("/members/seed-defaults");
      revalidatePath("/seed-vote/"+current.id);
    }
    const [poll]=await db.select().from(seedPolls).where(eq(seedPolls.id,current.id));
    if(poll.cancelReason) continue;
    const reminder=poll.endsAt.getTime()-now.getTime()<=day && poll.endsAt.getTime()-poll.startsAt.getTime()>day;
    const type=poll.closedAt?"SEED_POLL_RESULT":reminder?"SEED_POLL_REMINDER":"SEED_POLL_OPEN";
    const dedupeKey=type+":"+poll.id;
    const recipients=await db.select({id:users.id,result:seedPollMembers.result})
      .from(seedPollMembers).innerJoin(members,eq(members.id,seedPollMembers.memberId))
      .innerJoin(users,eq(users.memberId,members.id))
      .leftJoin(seedPollBallots,and(eq(seedPollBallots.pollId,poll.id),eq(seedPollBallots.voterId,members.id)))
      .leftJoin(notificationEvents,eq(notificationEvents.dedupeKey,sql`${dedupeKey + ":"} || ${users.id}::text`))
      .where(and(eq(seedPollMembers.pollId,poll.id),eq(members.clubId,poll.clubId),eq(users.clubId,poll.clubId),
        eq(members.status,"ACTIVE"),eq(users.isActive,true),isNull(notificationEvents.id),
        poll.closedAt?undefined:isNull(seedPollBallots.submittedAt)));
    if(!recipients.length) continue;
    await notifyUsers({clubId:poll.clubId,userIds:recipients.map(r=>r.id),type,dedupeKey,
      title:poll.closedAt?"Đã có kết quả Hạt giống":reminder?"Bạn chưa gửi phiếu Hạt giống":"Bình chọn Hạt giống đã mở",
      body:poll.title,url:"/seed-vote/"+poll.id,entityType:"seed_poll",entityId:poll.id,
      recipientContentByUserId:poll.closedAt?Object.fromEntries(recipients.map(r=>[r.id,{
        body:r.result?.reason??(r.result?.tier?"Hạt giống của bạn: Tier "+r.result.tier:poll.title),
      }])):undefined});
  }
  return Response.json({ok:true});
}
