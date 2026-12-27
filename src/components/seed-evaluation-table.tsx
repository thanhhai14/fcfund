"use client";

import { ReportImageExporter } from "@/components/report-image-exporter";
import { ListViewport } from "@/components/list-viewport";
import { useMemo, useState } from "react";
import { CollectionToolbar, ColumnVisibilityMenu, normalizeSearch, useColumnVisibility, type CollectionColumn } from "./collection-controls";
import { MemberIdentity } from "./member-identity";
import { comparePlacementRanking } from "@/lib/placement-ranking";
import { SeedTierSelect } from "./seed-tier-select";

type SeedRow = {
  id: string;
  name: string;
  memberId: string | null;
  avatarVersion: number | null;
  isGuest: boolean;
  seedTier: string | null;
  matchCount: number;
  placementCounts: number[];
  formScore: number;
  inferredMatchCount: number;
  lowForm: boolean;
  goalkeeperAvailable: boolean;
};

const SEED_ORDER: Record<string, number> = { TIER_1: 1, TIER_2: 2, TIER_3: 3, TIER_4: 4, TIER_5: 5, TIER_6: 6, TIER_7: 7 };
const SEED_COLUMNS: CollectionColumn[] = [{ id: "member", label: "Thành viên", required: true }, { id: "seed", label: "Seed trận này", required: true }, { id: "goalkeeper", label: "GK?", required: true }, { id: "matches", label: "Số trận" }, { id: "placements", label: "Thứ hạng" }, { id: "formScore", label: "Phong độ" }];

export function SeedEvaluationTable({ rows }: { rows: SeedRow[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [sort, setSort] = useState("NAME");
  const [seeds, setSeeds] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((row) => [row.id, row.seedTier ?? ""])));
  const [keepers, setKeepers] = useState(() => new Set(rows.filter(row => row.goalkeeperAvailable).map(row => row.id)));
  const missing = rows.filter(row => !seeds[row.id]);
  const maxPlacement = Math.max(0, ...rows.map((row) => row.placementCounts.length));
  const columns = useColumnVisibility("fcfund:seed-evaluation:columns", SEED_COLUMNS, ["matches", "placements", "formScore"]);
  const ordered = useMemo(() => [...rows].sort((a, b) => {
    if (sort === "SEED") return (SEED_ORDER[seeds[a.id]] ?? 99) - (SEED_ORDER[seeds[b.id]] ?? 99) || a.name.localeCompare(b.name, "vi");
    if (sort === "MATCHES") return b.matchCount - a.matchCount || a.name.localeCompare(b.name, "vi");
    if (sort === "PLACEMENT_RANKING") return comparePlacementRanking(a, b);
    if (sort === "FORM_ASC") return a.formScore - b.formScore || a.name.localeCompare(b.name, "vi");
    if (sort === "FORM_DESC") return b.formScore - a.formScore || a.name.localeCompare(b.name, "vi");
    return a.name.localeCompare(b.name, "vi");
  }), [rows, seeds, sort]);
  const search = normalizeSearch(query);
  const visibleCount = ordered.filter((row) => (!search || normalizeSearch(row.name).includes(search)) && (filter === "ALL" || (filter === "MISSING" ? !seeds[row.id] : seeds[row.id] === filter))).length;

  return <>
    <div className="seed-checks">
      <span aria-live="polite">Đã có Seed: {rows.length - missing.length}/{rows.length} · {keepers.size} GK
        {keepers.size < 2 && " (cần ít nhất 2 để chia đội)"}</span>
      {!!missing.length && <button className="button secondary" type="button" onClick={() => {
        setQuery(""); setFilter("MISSING");
      }}>Xem {missing.length} người thiếu Seed</button>}
    </div>
    <CollectionToolbar photo={<ReportImageExporter source="table" title="Đánh giá Seed của trận" disabled={!visibleCount} subtitle={(rows.some(r => seeds[r.id] !== (r.seedTier ?? "") || keepers.has(r.id) !== r.goalkeeperAvailable) ? "Bản nháp · " : "") + visibleCount + " thành viên"} />} query={query} onQueryChange={setQuery} placeholder="Tìm thành viên..." count={visibleCount}>
      <select aria-label="Lọc Seed" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="ALL">Mọi Seed</option><option value="MISSING">Chưa có Seed</option>{[1,2,3,4,5,6,7].map((tier) => <option key={tier} value={`TIER_${tier}`}>Tier {tier}</option>)}</select>
      <select aria-label="Sắp xếp" value={sort} onChange={(event) => setSort(event.target.value)}><option value="NAME">Tên A–Z</option><option value="SEED">Theo Seed</option><option value="PLACEMENT_RANKING">Thành tích thứ hạng</option><option value="MATCHES">Nhiều trận trước</option><option value="FORM_ASC">Phong độ thấp trước</option><option value="FORM_DESC">Phong độ cao trước</option></select>
      <ColumnVisibilityMenu columns={SEED_COLUMNS} hidden={columns.hidden} onToggle={columns.toggle} onReset={columns.reset} />
    </CollectionToolbar>
    <ListViewport className="seed-table-wrap"><table className="seed-table match-seeds"><thead><tr><th>Thành viên</th><th>Seed trận này</th><th className="seed-goalkeeper-heading">GK?</th>{columns.isVisible("matches") && <th>Số trận</th>}{columns.isVisible("placements") && <th>{maxPlacement ? `Thứ hạng 1→${maxPlacement}` : "Thứ hạng"}</th>}{columns.isVisible("formScore") && <th>Phong độ</th>}</tr></thead><tbody>{ordered.map((row) => {
      const visible = (!search || normalizeSearch(row.name).includes(search)) && (filter === "ALL" || (filter === "MISSING" ? !seeds[row.id] : seeds[row.id] === filter));
      const selectedTier = SEED_ORDER[seeds[row.id]];
      const placementCounts = Array.from({ length: maxPlacement }, (_, index) => row.placementCounts[index] ?? 0);
      return <tr data-seed-tier={selectedTier || undefined} className={`${!seeds[row.id] ? "missing-seed" : ""} ${row.lowForm ? "low-form" : ""} ${visible ? "" : "filtered-out"}`} key={row.id}><td><MemberIdentity memberId={row.memberId} name={row.name} avatarVersion={row.avatarVersion} secondary={row.isGuest ? "Khách" : row.inferredMatchCount ? `${row.inferredMatchCount} trận suy luận` : null} compact /></td><td><SeedTierSelect name={`seed_${row.id}`} aria-label={`Seed của ${row.name}`} value={seeds[row.id]} onChange={(event) => setSeeds((current) => ({ ...current, [row.id]: event.target.value }))} emptyLabel="Chọn Seed" required /></td><td className="seed-goalkeeper-cell"><input type="checkbox" name={`goalkeeper_${row.id}`} checked={keepers.has(row.id)} onChange={event => {
        const next = new Set(keepers);
        if (event.target.checked) next.add(row.id);
        else next.delete(row.id);
        setKeepers(next);
      }} aria-label={`${row.name} là GK`} /></td>{columns.isVisible("matches") && <td>{row.matchCount}</td>}{columns.isVisible("placements") && <td><strong className="member-placement-record" title={placementCounts.map((count, position) => `Hạng ${position + 1}: ${count} lần`).join(" · ")}>{placementCounts.length ? placementCounts.join("/") : "—"}</strong></td>}{columns.isVisible("formScore") && <td><strong className={`form-score ${row.lowForm ? "low" : ""}`}>{Math.round(row.formScore / 100)}</strong></td>}</tr>;
    })}</tbody></table></ListViewport>
  </>;
}
