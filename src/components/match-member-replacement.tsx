"use client";

import { replaceConfirmedMatchMemberAction } from "@/app/(app)/matches/[id]/actions";
import { formatMoney } from "@/lib/format";
import { Disclosure } from "./disclosure";
import { Icon } from "./icon";
import { MemberIdentity } from "./member-identity";
import { MutationForm, SubmitButton } from "./mutation-form";
import { SearchableMemberSelect, type MemberSelectOption } from "./searchable-member-select";

export function MatchMemberReplacement({
  matchId,
  versionId,
  teamMemberId,
  current,
  teamName,
  teamPlace,
  chargeQuantity,
  chargeAmount,
  options,
}: {
  matchId: string;
  versionId: string;
  teamMemberId: string;
  current: { memberId: string | null; name: string; avatarVersion: number | null };
  teamName: string;
  teamPlace: number | null;
  chargeQuantity: number;
  chargeAmount: number;
  options: MemberSelectOption[];
}) {
  return (
    <Disclosure label={<Icon name="transactions" />} triggerTooltip={`Thay cầu thủ: ${current.name}`} className="match-replacement-disclosure">
      <div className="replacement-heading">
        <span className="eyebrow">Điều chỉnh đội hình đã chốt</span>
        <h3>Thay người trong {teamName}</h3>
        <p>Người mới vào đúng đội của người được thay. Không bốc thăm lại.</p>
      </div>
      <MutationForm action={replaceConfirmedMatchMemberAction} confirmLabel="Thay cầu thủ"
        confirmMessage={data => `Thay ${current.name} bằng ${options.find(m => m.id === data.get("replacementMemberId"))?.name} trong ${teamName}? Các khoản phải thu liên quan sẽ được điều chỉnh.`} className="replacement-form" closeDisclosureOnSuccess>
        <input type="hidden" name="matchId" value={matchId} />
        <input type="hidden" name="versionId" value={versionId} />
        <input type="hidden" name="teamMemberId" value={teamMemberId} />
        <div className="replacement-current">
          <small>Người được thay</small>
          <MemberIdentity memberId={current.memberId} name={current.name} avatarVersion={current.avatarVersion} compact />
        </div>
        <SearchableMemberSelect
          name="replacementMemberId"
          label="Thành viên thay thế"
          placeholder="Tìm thành viên trong CLB..."
          options={options}
          required
        />
        <label>Lý do điều chỉnh<input name="reason" maxLength={300} placeholder="Ví dụ: ghi nhầm người tham gia" /></label>
        <div className="replacement-impact">
          <strong>Xem trước ảnh hưởng</strong>
          <span><Icon name="people-group" /> Giữ nguyên {teamName}{teamPlace ? ` · Hạng ${teamPlace}` : ""}</span>
          <span><Icon name="medal" /> Người được thay hiện có {chargeQuantity} lần phát sinh · {formatMoney(chargeAmount)}</span>
          <span><Icon name="chart" /> Chuyển khoản thủ công không trùng loại. Khoản tự động tính theo cấu hình của người mới khi ghi kết quả hoặc sau khi đã hủy kết quả.</span>
        </div>
        {!options.length && <p className="form-message error">Không còn thành viên hoạt động nào phù hợp để thay thế.</p>}
        <SubmitButton disabled={!options.length}>Xác nhận thay người</SubmitButton>
      </MutationForm>
    </Disclosure>
  );
}
