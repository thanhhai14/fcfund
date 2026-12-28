"use client";
import { useState } from "react";
import { MemberAvatar } from "@/components/member-identity";
import { SeedTierSelect } from "@/components/seed-tier-select";
import { MoneyInput } from "@/components/money-input";
import { SubmitButton } from "@/components/mutation-form";
import { BannerForm, BannerInput } from "@/components/tournament-banner";
import { MAX_TOURNAMENT_FINE } from "@/lib/positive-vnd";
import { formats } from "@/lib/tournament";
import { createTournament } from "./actions";

export type Entry = { id: string; name: string; avatar: number | null; tier: string; keeper: boolean };
export function Roster({ players, selectable = false, selectedIds = [] }: { players: Entry[]; selectable?: boolean; selectedIds?: string[] }) {
  const [query, setQuery] = useState("");
  const [list, setList] = useState(() => players.map((p) => ({ ...p, selected: !selectable || selectedIds.includes(p.id) })));
  const selected = list.filter((p) => p.selected);
  function change(id: string, patch: Partial<(typeof list)[number]>) {
    setList((rows) => rows.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }
  return (
    <>
      <div className="cup-line">
        <h3>
          {selected.length} cầu thủ · {selected.filter((p) => p.keeper).length} GK
        </h3>
        {selectable && (
          <button
            type="button"
            className="button secondary"
            onClick={() => setList(list.map((p) => ({ ...p, selected: selected.length !== list.length })))}
          >
            {selected.length === list.length ? "Bỏ chọn" : "Chọn tất cả"}
          </button>
        )}
      </div>
      <input
        type="search"
        placeholder="Tìm cầu thủ…"
        aria-label="Tìm cầu thủ"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="cup-person">
        <b>Thành viên</b>
        <b>Seed giải</b>
        <b>GK</b>
      </div>
      {list.map((p) => (
        <div
          key={p.id}
          className="cup-person"
          hidden={!p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())}
        >
          <div className="cup-player-choice">
            {selectable && (
              <input
                type="checkbox"
                id={"cup-player-" + p.id}
                name="player"
                value={p.id}
                checked={p.selected}
                onChange={(e) => change(p.id, { selected: e.target.checked })}
              />
            )}
            <span className="member-identity compact">
              <MemberAvatar preview memberId={p.id} name={p.name} avatarVersion={p.avatar} />
              <span><label htmlFor={selectable ? "cup-player-" + p.id : undefined}><strong>{p.name}</strong></label></span>
            </span>
          </div>
          <SeedTierSelect
            name={"tier_" + p.id}
            disabled={!p.selected}
            aria-label={"Seed " + p.name}
            emptyLabel="Chọn Tier"
            value={p.tier}
            onChange={(e) => change(p.id, { tier: e.target.value })}
          />
          <input
            type="checkbox"
            name={"gk_" + p.id}
            aria-label={"GK " + p.name}
            disabled={!p.selected}
            checked={p.keeper}
            onChange={(e) => change(p.id, { keeper: e.target.checked })}
          />
        </div>
      ))}
    </>
  );
}
export function CreateCup({ players, today }: { players: Entry[]; today: string }) {
  const [size, setSize] = useState(5),
    [count, setCount] = useState(4),
    [format, setFormat] = useState("cup");
  return (
    <BannerForm action={createTournament} className="cup-setup">
      <article className="panel cup-stack">
        <h2>Điều lệ giải</h2>
        <label>
          Tên giải
          <input name="title" required maxLength={120} placeholder="Trai Làng Cup" />
        </label>
        <label>
          Ngày khai mạc
          <input type="date" name="date" defaultValue={today} required />
        </label>
        <label>
          Địa điểm
          <input name="venue" maxLength={120} />
        </label>
        <BannerInput />
        <label>
          Thể thức
          <select name="format" value={format} onChange={(e) => setFormat(e.target.value)}>
            {Object.entries(formats).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {format === "groups" && <p>Hai bảng, mỗi bảng lấy 2 đội. Nhất bảng gặp nhì bảng còn lại.</p>}
        <div className="cup-pair">
          <label>
            Loại sân
            <select name="size" value={size} onChange={(e) => setSize(+e.target.value)}>
              {[5, 7, 11].map((n) => (
                <option key={n} value={n}>
                  Sân {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            Số đội
            <input
              type="number"
              min={format === "groups" ? 4 : 2}
              max={32}
              name="count"
              required
              defaultValue="4"
              onChange={(e) => setCount(+e.target.value)}
            />
          </label>
        </div>
        <small>
          Khi chia đội: tối thiểu {count * size} người, gồm ít nhất {count} GK. Không mượn GK.
        </small>
        <label>
          Tối thiểu mỗi đội khi thi đấu
          <input key={size} type="number" name="minimum" required min="1" max={size} defaultValue={size - 1} />
        </label>
        {format !== "cup" && (
          <label>
            Số lượt vòng tròn
            <select name="legs">
              <option value="1">1 lượt</option>
              <option value="2">2 lượt</option>
            </select>
          </label>
        )}
        {format !== "league" && count >= 4 && (
          <label className="check-field">
            <input type="checkbox" name="third" /> Tranh hạng ba
          </label>
        )}
        <label className="check-field">
          <input type="checkbox" name="suspendNext" /> Treo giò trận kế tiếp khi nhận hai vàng cùng trận hoặc đỏ trực tiếp
        </label>
        <div className="cup-pair">
          {["yellow", "red"].map((k) => (
            <label key={k}>
              Thẻ {k === "yellow" ? "vàng" : "đỏ"} (₫)
              <MoneyInput name={k} max={MAX_TOURNAMENT_FINE} />
            </label>
          ))}
        </div>
        <small>Hai thẻ vàng cùng trận chỉ phạt một thẻ đỏ. Tiền phạt chỉ thống kê trong giải.</small>
      </article>
      <article className="panel cup-stack">
        <h2>Danh sách tham gia</h2>
        <Roster players={players} selectable />
        <SubmitButton>Tạo giải đấu</SubmitButton>
      </article>
    </BannerForm>
  );
}
