import { and, eq, isNotNull } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { canManageDefaultSeeds } from "@/lib/permissions";
import { SeedVoteReturn } from "@/components/seed-vote-return";
import { AuthenticatedShell } from "@/components/authenticated-shell";
import { previewResults } from "@/lib/seed-poll-preview";
import { SeedRules } from "./rules";
import { VoteTabs } from "./vote-tabs";
import { db } from "@/db";
import { avatars, clubs, memberDefaultSeeds, memberProfiles, members, seedPollBallots, seedPollMembers, seedPollRatings, seedPolls } from "@/db/schema";
import { formatDateTime } from "@/lib/format";
import { Ballot } from "./ballot";

export const metadata = { title:"Bình chọn Hạt giống", robots:{index:false,follow:false} };

export default async function VotePage({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user=await getCurrentUser();
  if (!user) redirect("/login?next="+encodeURIComponent("/seed-vote/"+id));
  const manager=await canManageDefaultSeeds(user.role);
  const [member] = user.memberId ? await db.select({id:members.id}).from(members)
    .where(and(eq(members.id,user.memberId),eq(members.clubId,user.clubId),eq(members.status,"ACTIVE"))) : [];
  if (!member && !manager) return <AuthenticatedShell><section className="panel">Cần liên kết tài khoản với thành viên đang hoạt động. <Link href="/dashboard">Về tổng quan</Link></section></AuthenticatedShell>;
  const [data] = await db.select({poll:seedPolls, timezone:clubs.timezone}).from(seedPolls)
    .innerJoin(clubs,eq(clubs.id,seedPolls.clubId)).where(and(eq(seedPolls.id,id),eq(seedPolls.clubId,user.clubId)));
  if (!data) notFound();
  const {poll,timezone}=data;
  const rows = await db.select({id:seedPollMembers.memberId,name:seedPollMembers.name,goalkeeper:seedPollMembers.goalkeeper,
    previous:memberDefaultSeeds.seedTier,status:members.status,nickname:memberProfiles.nickname,shirt:memberProfiles.shirtNumber,avatar:avatars.updatedAt,result:seedPollMembers.result})
    .from(seedPollMembers)
    .innerJoin(members,and(eq(members.id,seedPollMembers.memberId),eq(members.clubId,user.clubId)))
    .leftJoin(memberDefaultSeeds,eq(memberDefaultSeeds.memberId,seedPollMembers.memberId))
    .leftJoin(memberProfiles,eq(memberProfiles.memberId,seedPollMembers.memberId))
    .leftJoin(avatars,eq(avatars.memberId,seedPollMembers.memberId)).where(eq(seedPollMembers.pollId,id)).orderBy(seedPollMembers.name);
  const voter=rows.find(r=>r.id===member?.id);
  const [mine] = voter ? await db.select().from(seedPollBallots).where(and(eq(seedPollBallots.pollId,id),eq(seedPollBallots.voterId,voter.id))) : [];
  const choices = mine ? await db.select().from(seedPollRatings).where(and(eq(seedPollRatings.pollId,id),eq(seedPollRatings.voterId,mine.voterId))) : [];
  const now = new Date();
  const open=!poll.closedAt && now>=poll.startsAt && now<poll.endsAt;
  const official = await db.select({voter:seedPollRatings.voterId,target:seedPollRatings.memberId,tier:seedPollRatings.tier})
    .from(seedPollRatings).innerJoin(seedPollBallots,and(eq(seedPollBallots.pollId,seedPollRatings.pollId),
      eq(seedPollBallots.voterId,seedPollRatings.voterId)))
    .where(and(eq(seedPollRatings.pollId,id),isNotNull(seedPollBallots.submittedAt)));
  const phase = poll.cancelReason ? "cancelled" : poll.closedAt ? "closed" :
    now < poll.startsAt ? "scheduled" : open ? "open" : "waiting";
  const preview = phase === "open" || phase === "waiting";
  const estimates = preview ? previewResults(rows.map(r => ({
    id: r.id, previous: r.previous, active: r.status === "ACTIVE",
  })), official) : null;
  const players = rows.map(r => ({
    id: r.id, name: r.name, goalkeeper: r.goalkeeper, avatar: r.avatar?.getTime() ?? null,
    result: estimates ? estimates.get(r.id) ?? null : r.result,
  }));
  return <AuthenticatedShell>
    <SeedVoteReturn clear />
    <VoteTabs key={id} phase={phase} manager={manager} title={poll.title} viewer={user.memberId}
      players={players} ratings={official} submitted={!!mine?.submittedAt} updated={formatDateTime(now,timezone)}
      info={<section className="panel form-stack poll-info">
        <span className="eyebrow">{poll.cancelReason?"Đã hủy":poll.closedAt?"Đã tổng kết":open?"Đang bình chọn":now<poll.startsAt?"Sắp diễn ra":"Đã hết hạn · Chờ tổng kết"}</span>
        <h2>{poll.title}</h2>
        <small>{formatDateTime(poll.startsAt,timezone)} → {formatDateTime(poll.endsAt,timezone)}</small>
        {poll.instructions && <p>{poll.instructions}</p>}
        <small>{new Set(official.map(r=>r.voter)).size} phiếu đã gửi · {rows.length} cầu thủ</small>
        {open && !mine?.submittedAt && voter && <strong>Ngay khi gửi, mọi thành viên đã đăng nhập cùng đội sẽ thấy tên bạn và từng lựa chọn. Bản nháp chỉ mình bạn thấy.</strong>}
        <SeedRules />
      </section>}>
      {voter && (open || mine?.submittedAt) ? <Ballot key={id+voter.id} voterId={voter.id} pollId={id}
        rows={rows.map(r=>({id:r.id,name:r.name,goalkeeper:r.goalkeeper,avatar:r.avatar?.getTime()??null,
          search:[r.name,r.nickname,r.shirt].join(" ")}))}
        initial={Object.fromEntries(choices.map(r=>[r.memberId,r.tier]))} revision={mine?.revision??0} submitted={!!mine?.submittedAt} />
        : open && <p className="panel">Bạn có thể xem kết quả nhưng không thuộc danh sách bỏ phiếu của đợt này.</p>}
    </VoteTabs>
  </AuthenticatedShell>;
}
