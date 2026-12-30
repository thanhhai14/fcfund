import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { clubs, seedPollBallots, seedPollMembers, seedPolls } from "@/db/schema";
import { formatDateTime, shiftDate } from "@/lib/format";
import { SettingsSubgroup } from "@/components/settings-group";
import { MemberIdentity } from "@/components/member-identity";
import { MutationForm, SubmitButton } from "@/components/mutation-form";
import { Icon } from "@/components/icon";
import { PollSetup } from "./poll-setup";
import { PollShare } from "./poll-share";
import { cancelSeedPoll, closeSeedPoll } from "./poll-actions";

export async function PollPanel({ clubId, rows }: {
  clubId: string; rows: React.ComponentProps<typeof PollSetup>["rows"];
}) {
  const [club] = await db.select({ timezone: clubs.timezone }).from(clubs).where(eq(clubs.id,clubId));
  const timezone = club.timezone;
  const now = new Date();
  const avatars = new Map(rows.map(r => [r.id, r.avatarVersion]));
  const start = new Intl.DateTimeFormat("sv-SE",{ timeZone:timezone, year:"numeric",month:"2-digit",
    day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23" }).format(now).replace(" ","T");
  const polls = await db.select().from(seedPolls).where(eq(seedPolls.clubId, clubId)).orderBy(desc(seedPolls.createdAt));
  const ballots = polls.length ? await db.select().from(seedPollBallots).where(inArray(seedPollBallots.pollId,polls.map(p=>p.id))) : [];
  const roster = polls.length ? await db.select().from(seedPollMembers)
    .where(inArray(seedPollMembers.pollId,polls.map(p=>p.id)))
    .orderBy(seedPollMembers.name) : [];
  return <section className="poll-panel">
    {!polls.some(p => !p.closedAt) && <PollSetup rows={rows} start={start} end={shiftDate(start.slice(0,10),3)+"T22:00"} timezone={timezone} />}
    {!polls.length && <p className="panel-note">Chưa có đợt bình chọn. Danh sách thành viên được chốt khi tạo đợt.</p>}
    {polls.map(p => {
      const list = roster.filter(r => r.pollId === p.id);
      const progress = new Map(ballots.filter(b=>b.pollId===p.id).map(b=>[b.voterId,b.submittedAt]));
      const status = p.cancelReason ? "Đã hủy" : p.closedAt ? "Đã tổng kết" :
        p.startsAt > now ? "Sắp diễn ra" : p.endsAt <= now ? "Chờ tổng kết" : "Đang bình chọn";
      const submitted = Array.from(progress.values()).filter(Boolean).length;
      const drafts = progress.size - submitted;
      return <article className="panel poll-summary" key={p.id}>
        <header>
          <span className="eyebrow">{status}</span>
          <h2>{p.title}</h2>
          <div className="poll-dates">
            <span><Icon name="calendar" /> {formatDateTime(p.startsAt, timezone)}</span>
            <span>→ {formatDateTime(p.endsAt, timezone)}</span>
          </div>
          {p.instructions && <p>{p.instructions}</p>}
        </header>
        {!p.cancelReason && <PollShare id={p.id} title={p.title} closed={!!p.closedAt} />}
        <SettingsSubgroup icon="users" title={list.length+" thành viên"}
          description={submitted+" đã gửi · "+drafts+" đang lưu nháp"} badge={submitted+"/"+list.length} positive={submitted>0}>
          <div className="poll-status-list">{list.map(m =>
            <div key={m.memberId}>
              <MemberIdentity memberId={m.memberId} name={m.name} avatarVersion={avatars.get(m.memberId)}
                compact secondary={m.goalkeeper ? "GK" : undefined} />
              <small className={progress.get(m.memberId) ? "subgroup-badge positive" : "subgroup-badge"}>
                {progress.get(m.memberId)?"Đã gửi":progress.has(m.memberId)?"Bản nháp":"Chưa gửi"}
              </small>
            </div>
          )}</div>
        </SettingsSubgroup>
        {!p.closedAt && p.startsAt <= now && <SettingsSubgroup icon="check" title="Đóng và tổng kết"
          description="Áp dụng kết quả vào Hạt giống mặc định">
          <MutationForm action={closeSeedPoll} className="form-stack"
          confirmMessage="Khóa gửi phiếu và áp dụng kết quả ngay vào Hạt giống mặc định?">
          <p className="panel-note">Sau khi đóng, không thể gửi thêm phiếu. Thành viên có dưới 10 đánh giá hợp lệ sẽ giữ nguyên Hạt giống.</p>
          <input type="hidden" name="pollId" value={p.id} />
          <SubmitButton><Icon name="check" /> Xác nhận tổng kết</SubmitButton>
          </MutationForm>
        </SettingsSubgroup>}
        {p.cancelReason && <p>Lý do hủy: {p.cancelReason}</p>}
        {!p.closedAt && p.endsAt > now && <SettingsSubgroup icon="ban" title="Hủy đợt bình chọn"
          description="Giữ nguyên Hạt giống và lịch sử phiếu">
          <MutationForm action={cancelSeedPoll} className="form-stack" confirmMessage="Hủy vĩnh viễn đợt này? Không cập nhật Hạt giống.">
            <input type="hidden" name="pollId" value={p.id} />
            <label>Lý do hủy<input name="reason" maxLength={500} required /></label>
            <SubmitButton variant="danger"><Icon name="ban" /> Xác nhận hủy</SubmitButton>
          </MutationForm>
        </SettingsSubgroup>}
      </article>;
    })}
  </section>;
}
