"use client";
import { ReportImageExporter } from "@/components/report-image-exporter";
import { ListViewport } from "@/components/list-viewport";
import { confirmAction } from "@/components/ui-feedback";

import { startTransition, useActionState, useContext, useState, useTransition } from "react";
import { DrawControls } from "@/components/team-draw-experience";
import { useRouter } from "next/navigation";
import { CollectionToolbar, normalizeSearch } from "@/components/collection-controls";
import { MemberIdentity } from "@/components/member-identity";
import { SeedTierSelect } from "@/components/seed-tier-select";
import { ACTIVE_SEED_TIERS, SEED_LABELS, compareCupSeeds, isActiveSeedTier } from "@/lib/seed-tier";
import type { Player, Tournament } from "@/lib/tournament";
import type { Save } from "./score";

const searchKey = (name: string) => normalizeSearch(name).replaceAll("đ", "d");

export function CupSeeds({ t, action }: { t: Tournament; action: Save }) {
  const controls = useContext(DrawControls);
  if (!controls) throw new Error("Thiếu bộ điều khiển bốc thăm.");
  const { draw, drawing } = controls;
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("tier");
  const [changes, setChanges] = useState<Record<string, Partial<Pick<Player, "tier" | "keeper">>>>({});
  const [notice, setNotice] = useState("");
  const [result, submit, pending] = useActionState(async (_: unknown, data: FormData) => {
    const response = await action(data);
    startTransition(() => {
      if (response.ok) setChanges({});
      setNotice(response.message);
    });
    return response;
  }, null);
  const busy = pending || refreshing || drawing;
  const rows = t.roster.map((p) => ({ ...p, ...changes[p.id] }));
  const dirty = rows.some((p, i) => p.tier !== t.roster[i].tier || p.keeper !== t.roster[i].keeper);
  const keepers = rows.filter((p) => p.keeper).length;
  const search = searchKey(query);
  const visible = (p: Player) => (!filter || filter === p.tier) && searchKey(p.name).includes(search);
  const count = rows.filter(visible).length;
  rows.sort((a, b) => compareCupSeeds(a, b, sort));

  function change(id: string, patch: Partial<Pick<Player, "tier" | "keeper">>) {
    setNotice("");
    setChanges((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  async function refresh() {
    if (dirty && !await confirmAction("Bỏ thay đổi chưa lưu và tải lại Tier, GK đã lưu của giải?")) return;
    setChanges({});
    setNotice("");
    setFilter("");
    setQuery("");
    startRefresh(() => router.refresh());
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const button = (event.nativeEvent as SubmitEvent).submitter;
        if (busy || !button) return;
        // Keep the controlled Tier selects intact instead of resetting them to their first option.
        const data = new FormData(event.currentTarget, button);
        if (data.get("op") === "draw") return draw(data);
        startTransition(() => submit(data));
      }}
      className="cup-stack cup-seeds"
      aria-busy={busy}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type === "text")
          e.preventDefault();
      }}
    >
      <div className="cup-line">
        <strong>
          {rows.length} cầu thủ · {keepers}/{t.rules.count} GK tối thiểu
        </strong>
        <button type="button" className="button secondary" disabled={busy} onClick={refresh}>
          {refreshing ? "Đang tải…" : "Làm mới"}
        </button>
      </div>
      <CollectionToolbar photo={<ReportImageExporter cupPhoto source="table" title="Seed giải đấu" disabled={!count} subtitle={(dirty ? "Bản nháp · " : "") + count + " thành viên"} />} query={query} onQueryChange={setQuery} placeholder="Tìm thành viên..." count={count}>
        <select aria-label="Lọc theo Tier" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Mọi Tier</option>
          {ACTIVE_SEED_TIERS.map((tier) => (
            <option key={tier} value={tier}>
              {SEED_LABELS[tier]}
            </option>
          ))}
        </select>
        <select aria-label="Sắp xếp" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="tier">Tier 1 → 7</option>
          <option value="low">Tier 7 → 1</option>
          <option value="name">Tên A–Z</option>
          <option value="reverse">Tên Z–A</option>
        </select>
      </CollectionToolbar>
      <ListViewport className="seed-table-wrap">
        <table className="seed-table">
          <thead>
            <tr>
              <th>Thành viên</th>
              <th>Tier giải</th>
              <th className="seed-goalkeeper-heading">GK?</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} hidden={!visible(p)} data-seed-tier={p.tier.slice(5)}>
                <td>
                  <MemberIdentity preview memberId={p.id} name={p.name} avatarVersion={p.avatar} compact />
                </td>
                <td>
                  <SeedTierSelect
                    name={"tier_" + p.id}
                    aria-label={"Tier của " + p.name}
                    emptyLabel="Chọn Tier"
                    value={p.tier}
                    disabled={busy}
                    onChange={(e) => {
                      const tier = e.target.value;
                      if (isActiveSeedTier(tier)) change(p.id, { tier });
                    }}
                  />
                </td>
                <td className="seed-goalkeeper-cell">
                  <input
                    type="checkbox"
                    name={"gk_" + p.id}
                    aria-label={p.name + " là GK"}
                    checked={p.keeper}
                    disabled={busy}
                    onChange={(e) => change(p.id, { keeper: e.target.checked })}
                  />
                </td>
              </tr>
            ))}
            {!count && (
              <tr>
                <td colSpan={3}>Không tìm thấy thành viên phù hợp.</td>
              </tr>
            )}
          </tbody>
        </table>
      </ListViewport>
      {keepers < t.rules.count && (
        <small className="cup-alert">Cần thêm {t.rules.count - keepers} GK để bốc thăm.</small>
      )}
      <div role="status" className={!busy && notice && !result?.ok ? "cup-alert" : ""}>
        {busy ? "Đang cập nhật…" : notice || (dirty ? "Có thay đổi chưa lưu." : "")}
      </div>
      <div className="cup-pair">
        <button type="submit" name="op" value="seeds" className="button secondary" disabled={busy || !dirty}>
          Lưu Tier &amp; GK
        </button>
        <button
          type="submit"
          name="op"
          value="draw"
          className="button primary"
          disabled={busy || keepers < t.rules.count}
        >
          {t.teams.length ? "Bốc lại đội hình nháp" : "Bốc thăm chia đội"}
        </button>
      </div>
    </form>
  );
}
