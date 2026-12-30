import { and, eq, isNotNull } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { canManageDefaultSeeds } from "@/lib/permissions";
import { SeedVoteReturn } from "@/components/seed-vote-return";
import { SettingsSubgroup } from "@/components/settings-group";
import { db } from "@/db";
import { avatars, clubs, memberProfiles, members, seedPollBallots, seedPollMembers, seedPollRatings, seedPolls } from "@/db/schema";
import { formatDateTime } from "@/lib/format";
import { Ballot } from "./ballot";
import { SubmittedBallots } from "./submitted";
import { SeedTierBadge } from "@/components/seed-tier-badge";
import { MemberAvatar } from "@/components/member-identity";

export const metadata = { title:"Bình chọn Hạt giống", robots:{index:false,follow:false} };

export default async function VotePage({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user=await getCurrentUser();
  if (!user) redirect("/login?next="+encodeURIComponent("/seed-vote/"+id));
  const manager=await canManageDefaultSeeds(user.role);
  const [member] = user.memberId ? await db.select({id:members.id}).from(members)
    .where(and(eq(members.id,user.memberId),eq(members.clubId,user.clubId),eq(members.status,"ACTIVE"))) : [];
  if (!member && !manager) return <main className="poll-page">Cần liên kết tài khoản với thành viên đang hoạt động. <Link href="/dashboard">Về tổng quan</Link></main>;
  const [data] = await db.select({poll:seedPolls, timezone:clubs.timezone}).from(seedPolls)
    .innerJoin(clubs,eq(clubs.id,seedPolls.clubId)).where(and(eq(seedPolls.id,id),eq(seedPolls.clubId,user.clubId)));
  if (!data) notFound();
  const {poll,timezone}=data;
  const rows = await db.select({id:seedPollMembers.memberId,name:seedPollMembers.name,goalkeeper:seedPollMembers.goalkeeper,
    nickname:memberProfiles.nickname,shirt:memberProfiles.shirtNumber,avatar:avatars.updatedAt,result:seedPollMembers.result})
    .from(seedPollMembers).leftJoin(memberProfiles,eq(memberProfiles.memberId,seedPollMembers.memberId))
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
  return <main className="poll-page">
    <SeedVoteReturn clear />
    <Link href={manager?"/members/seed-defaults?tab=polls":"/dashboard"}>← {manager?"Hạt giống":"Tổng quan"}</Link>
    <section className="panel form-stack">
      <span className="eyebrow">{poll.cancelReason?"Đã hủy":poll.closedAt?"Đã tổng kết":open?"Đang bình chọn":now<poll.startsAt?"Sắp diễn ra":"Đã hết hạn"}</span>
      <h1>{poll.title}</h1>
      <small>{formatDateTime(poll.startsAt,timezone)} → {formatDateTime(poll.endsAt,timezone)}</small>
      {poll.instructions && <p>{poll.instructions}</p>}
      {open && <>
        <p>Tier 1 mạnh nhất, Tier 7 thấp nhất. Chọn Chưa rõ nếu không đủ thông tin. Tự đánh giá không tính điểm.</p>
        <strong>Ngay khi gửi, mọi thành viên đã đăng nhập cùng đội sẽ thấy tên bạn và từng lựa chọn. Bản nháp chỉ mình bạn thấy.</strong>
        <SettingsSubgroup title="Cách tính Hạt giống" icon="info">
          <p>Với ít nhất 10 điểm từ người khác, nếu 80% trở lên cách trung vị không quá 1 Tier thì loại từng điểm cách trung vị từ 3 Tier. Còn dưới 10 điểm thì giữ nguyên Hạt giống. Chỉ làm tròn lên nếu phần lẻ lớn hơn 0,55.</p>
        </SettingsSubgroup>
      </>}
    </section>
    {voter && (open || mine?.submittedAt) ? <Ballot key={id+voter.id} voterId={voter.id} pollId={id}
      rows={rows.map(r=>({id:r.id,name:r.name,goalkeeper:r.goalkeeper,avatar:r.avatar?.getTime()??null,
        search:[r.name,r.nickname,r.shirt].join(" ")}))}
      initial={Object.fromEntries(choices.map(r=>[r.memberId,r.tier]))} revision={mine?.revision??0} submitted={!!mine?.submittedAt} />
      : open && <p>Bạn không thuộc danh sách bỏ phiếu của đợt này.</p>}
    {poll.closedAt && !poll.cancelReason && <section className="panel form-stack seed-badges poll-results">
      <h2>Kết quả Hạt giống</h2>
      {rows.map(({id,name,avatar,goalkeeper,result:r}) => {
        if (!r) return null;
        const previous = r.previous ? Number(r.previous.slice(-1)) : null;
        const delta = previous && r.tier && !r.reason ? previous - r.tier : 0;
        return <SettingsSubgroup key={id} name="seed-results"
          icon={<MemberAvatar memberId={id} name={name} avatarVersion={avatar} />}
          title={<>{name}{goalkeeper && <span className="poll-gk">GK</span>}</>}
          description={<>
            <span className="poll-change">
              <SeedTierBadge tier={previous} />
              {r.reason ? <span>Giữ nguyên</span> : <>
                <span>→</span><SeedTierBadge tier={r.tier} />
                {delta !== 0 && <b className={delta>0?"money-in":"money-out"}>{delta>0?"↑":"↓"} {Math.abs(delta)}</b>}
              </>}
            </span>
            {r.count} phiếu hợp lệ{r.reason && " · "+r.reason}
          </>}>
          <p>Trung bình: {r.count?(r.sum/r.count).toLocaleString("vi-VN",{maximumFractionDigits:4}):"—"}</p>
          <div className="poll-distribution">{r.distribution.map((count,i)=>
            <span key={i}><SeedTierBadge tier={i+1} /> {count}</span>)}</div>
          {r.flagged.length>0 && <small>Không tính {r.flagged.length} điểm cách trung vị {r.median} từ 3 Tier vì ít nhất 80% điểm ở trong khoảng ±1 Tier.</small>}
        </SettingsSubgroup>;
      })}
    </section>}
    {official.length>0 && <SubmittedBallots viewer={user.memberId} ratings={official}
      players={rows.map(r=>({id:r.id, name:r.name, avatar:r.avatar?.getTime()??null, goalkeeper:r.goalkeeper,
        excluded:r.result?.flagged??[], median:r.result?.median??null}))} />}
  </main>;
}
