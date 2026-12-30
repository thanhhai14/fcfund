"use client";

import { useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { Icon } from "@/components/icon";
import { MemberIdentity } from "@/components/member-identity";
import { MutationForm, SubmitButton } from "@/components/mutation-form";
import { MIN_RATINGS } from "@/lib/seed-poll-score";
import { createSeedPoll } from "./poll-actions";

type Candidate = { id: string; name: string; avatarVersion: number | null; linked: boolean; goalkeeper: boolean };

export function PollSetup({ rows, start, end, timezone }: {
  rows: Candidate[]; start: string; end: string; timezone: string;
}) {
  return <Disclosure className="action-disclosure" label={<><Icon name="plus" /> Tạo bình chọn</>}>
    <SetupForm rows={rows} start={start} end={end} timezone={timezone} />
  </Disclosure>;
}

function SetupForm({ rows, start, end, timezone }: {
  rows: Candidate[]; start: string; end: string; timezone: string;
}) {
  const [selected,setSelected] = useState(() => new Set(rows.map(r => r.id)));
  const roster = rows.filter(r => selected.has(r.id));
  const linked = roster.filter(r => r.linked).length;
  return <MutationForm action={createSeedPoll} closeDisclosureOnSuccess className="form-stack"
    confirmMessage="Chốt danh sách này? Thành viên mới và người được kích hoạt lại ngoài danh sách sẽ không được bổ sung.">
    <label>Tên đợt bình chọn<input required maxLength={120} name="title"
      defaultValue={`Đánh giá Hạt giống tháng ${start.slice(5,7)}/${start.slice(0,4)}`} /></label>
    <div className="form-row">
      <label>Bắt đầu<input required type="datetime-local" name="startsAt" defaultValue={start} /></label>
      <label>Kết thúc<input required type="datetime-local" name="endsAt" defaultValue={end} /></label>
    </div>
    <small>Múi giờ: {timezone}</small>
    <label>Hướng dẫn<textarea name="instructions" maxLength={1500} rows={2} /></label>
    <strong aria-live="polite">{roster.length}/{rows.length} thành viên · {linked} có tài khoản · {roster.filter(r => r.goalkeeper).length} GK</strong>
    {linked <= MIN_RATINGS && <small role="status">Cần ít nhất 11 người có thể gửi phiếu để mỗi người có cơ hội nhận 10 đánh giá từ người khác.</small>}
    <div className="poll-roster">
      {rows.map(r => <label key={r.id} className="check-field">
        <input type="checkbox" name="memberId" value={r.id} checked={selected.has(r.id)}
          onChange={e => { const next = new Set(selected); if (e.target.checked) next.add(r.id); else next.delete(r.id); setSelected(next); }} />
        <MemberIdentity memberId={r.id} name={r.name} avatarVersion={r.avatarVersion} compact
          secondary={[r.goalkeeper && "GK", !r.linked && "Chưa liên kết"].filter(Boolean).join(" · ")} />
      </label>)}
    </div>
    <SubmitButton disabled={roster.length <= MIN_RATINGS}><Icon name="check" /> Tạo bình chọn</SubmitButton>
  </MutationForm>;
}
