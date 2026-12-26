"use client";
import { SettingsGroup } from "@/components/settings-group";

import { useState } from "react";
import { MutationForm, SubmitButton } from "@/components/mutation-form";
import { openingScheduleSlots, type Tournament } from "@/lib/tournament";
import type { Save } from "./score";
import { cupTeamColorStyle } from "./team-name";

export function ManualSchedule({ t, action }: { t: Tournament; action: Save }) {
  const [slots, setSlots] = useState(() => t.teams.map(() => ""));
  const chosen = new Set(slots.filter(Boolean));
  const ready = chosen.size === t.teams.length;
  return (
    <SettingsGroup title="Tự chọn cặp đấu" icon="calendar-check"
      description="Sắp xếp các đội thi đấu thủ công">
      <MutationForm action={action} className="cup-stack">
        <input type="hidden" name="op" value="manual-schedule" />
        {slots.map((team, i) => <input key={i} type="hidden" name="slot" value={team} />)}
        <p>{t.rules.format === "cup"
          ? "Chọn cặp mở màn và đội miễn vòng đầu (nếu có). Các vòng sau đi theo nhánh đã xếp."
          : t.rules.format === "groups"
            ? "Chọn đội vào từng bảng và xếp cặp vòng 1. Hệ thống tạo các vòng còn lại và nhánh bán kết chéo."
            : "Chọn cặp vòng 1 và đội nghỉ nếu số đội lẻ. Hệ thống sinh các vòng còn lại để mọi đội gặp nhau đủ lượt."}</p>
        {openingScheduleSlots(t).map(group => (
          <section className="cup-stack" key={group.label} aria-label={group.label}>
            <h3>{group.label}</h3>
            {group.entries.map(({ positions, idle }, i) => (
              <fieldset key={positions[0]}>
                <legend>{positions.length === 1 ? idle : "Cặp " + (i + 1)}</legend>
                <div className={positions.length === 2 ? "cup-pair" : undefined}>
                  {positions.map((slot, side) => (
                    <label key={slot}>{positions.length === 1 ? "Đội" : "Đội " + (side + 1)}
                      <select required className={slots[slot] === "" ? undefined : "cup-team-select"} style={slots[slot] === "" ? undefined : cupTeamColorStyle(Number(slots[slot]), t.teams[Number(slots[slot])].color)} value={slots[slot]} onChange={event => {
                        const value = event.target.value;
                        setSlots(current => current.map((team, j) => j === slot ? value : team));
                      }}>
                        <option value="">Chọn đội</option>
                        {t.teams.map((team, index) => (
                          <option key={index} value={index} disabled={chosen.has(String(index)) && slots[slot] !== String(index)}>
                            {team.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </section>
        ))}
        <small aria-live="polite">Đã chọn {chosen.size}/{t.teams.length} đội. Sau khi lưu, lịch đấu được cố định.</small>
        <SubmitButton disabled={!ready}>Lưu lịch tự chọn</SubmitButton>
      </MutationForm>
    </SettingsGroup>
  );
}
