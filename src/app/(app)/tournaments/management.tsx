"use client";
import { SettingsGroup } from "@/components/settings-group";

import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { useState } from "react";
import { MutationForm, SubmitButton } from "@/components/mutation-form";
import { SearchableMemberSelect, type MemberSelectOption } from "@/components/searchable-member-select";
import { SeedTierSelect } from "@/components/seed-tier-select";
import { Roster, type Entry } from "./setup";
import type { Save } from "./score";
import { cupTeamColorStyle } from "./team-name";

type TeamOption = { index: number; color?: string; name: string; blocked: boolean; players: { id: string; name: string; keeper: boolean }[] };

export function ChangePlayer({ action, teams, outsiders }: { action: Save; teams: TeamOption[]; outsiders: MemberSelectOption[] }) {
  const [index, setIndex] = useState(teams.find(team => !team.blocked)?.index);
  const [outgoing, setOutgoing] = useState("");
  const selected = teams.find(team => team.index === index && !team.blocked);
  return <SettingsGroup title="Bổ sung / thay cầu thủ ngoài danh sách giải" icon="transactions"
    description="Điều chỉnh nhân sự sau khi chốt đội">
    <p>Không đổi lịch thi đấu hoặc kết quả bốc thăm gốc. Chỉ chỉnh đội chưa ghi kết quả.</p>
    {!selected || !outsiders.length ? <p>{!selected ? "Không còn đội nào có thể chỉnh." : "Không còn thành viên hoạt động ngoài danh sách giải."}</p> : (
      <MutationForm action={action} className="cup-stack">
        <input type="hidden" name="op" value="change-player" />
        <label>Đội nhận cầu thủ
          <select name="teamIndex" className="cup-team-select" style={cupTeamColorStyle(selected.index, selected.color)} value={index} onChange={event => { setIndex(Number(event.target.value)); setOutgoing(""); }}>
            {teams.map(team => <option key={team.index} value={team.index} disabled={team.blocked}>
              {team.name}{team.blocked ? " · Đã có kết quả" : ""}
            </option>)}
          </select>
        </label>
        <label>Thao tác
          <select name="outgoing" value={outgoing} onChange={event => setOutgoing(event.target.value)}>
            <option value="">Bổ sung cầu thủ sân</option>
            {selected.players.map(player => <option key={player.id} value={player.id}>
              Thay {player.name}{player.keeper ? " (GK)" : ""}
            </option>)}
          </select>
        </label>
        {selected.players.some(player => player.id === outgoing && player.keeper) &&
          <p>Cầu thủ mới sẽ đảm nhận vị trí GK.</p>}
        <SearchableMemberSelect name="incoming" label="Cầu thủ mới" options={outsiders} required />
        <label>Tier trong giải <SeedTierSelect name="tier" allowEmpty emptyLabel="Dùng Seed mặc định" /></label>
        <SubmitButton>{outgoing ? "Lưu thay cầu thủ" : "Lưu cầu thủ bổ sung"}</SubmitButton>
      </MutationForm>
    )}
  </SettingsGroup>;
}

export function TournamentManagement({ action, players, selectedIds, hasDraw }: {
  action: Save; players: Entry[]; selectedIds: string[]; hasDraw: boolean;
}) {
  return <div className="cup-stack cup-management">
    <SettingsGroup title="Chọn lại thành viên tham gia" icon="users"
      description="Cập nhật danh sách cầu thủ trước khi chốt đội">
      <MutationForm action={action} className="cup-stack">
        <input type="hidden" name="op" value="roster" />
        {hasDraw && <p>Đổi danh sách sẽ bỏ đội hình nháp hiện tại. Bạn cần bốc thăm lại trước khi chốt.</p>}
        <Roster players={players} selectable selectedIds={selectedIds} />
        {hasDraw ? <ConfirmSubmitButton className="button primary" message="Lưu danh sách mới và bỏ đội hình bốc thăm hiện tại?">
          Lưu danh sách tham gia
        </ConfirmSubmitButton> : <SubmitButton>Lưu danh sách tham gia</SubmitButton>}
      </MutationForm>
    </SettingsGroup>
  </div>;
}
