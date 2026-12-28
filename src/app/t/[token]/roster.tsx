"use client";

import { ReportImageExporter } from "@/components/report-image-exporter";
import { ListViewport } from "@/components/list-viewport";
import { useState } from "react";
import { MemberIdentity } from "@/components/member-identity";
import { compareCupSeeds, SEED_LABELS, type SeedTier } from "@/lib/seed-tier";

type Entry = { name: string; tier: SeedTier; keeper: boolean; avatarUrl: string | null; position: number };

export function PublicRoster({ players }: { players: Entry[] }) {
  const [sort, setSort] = useState("tier");
  const rows = [...players].sort((a, b) => compareCupSeeds(a, b, sort));
  return <section className="cup-tile cup-stack public-roster">
    <div className="cup-line">
      <h2>Danh sách tham gia</h2>
      <select aria-label="Sắp xếp thành viên" value={sort} onChange={e => setSort(e.target.value)}>
        <option value="tier">Tier 1 → 7</option>
        <option value="low">Tier 7 → 1</option>
        <option value="name">Tên A–Z</option>
        <option value="reverse">Tên Z–A</option>
      </select>
    </div>
    <ReportImageExporter cupPhoto source="table" title="Thành viên tham gia giải" disabled={!rows.length} />
    <ListViewport className="seed-table-wrap">
      <table className="seed-table">
        <thead><tr><th>Thành viên</th><th>Tier giải</th><th>GK</th></tr></thead>
        <tbody>{rows.map(p => <tr key={p.position} data-seed-tier={p.tier.slice(5)}>
          <td><MemberIdentity preview compact name={p.name} avatarUrl={p.avatarUrl} /></td>
          <td><strong>{SEED_LABELS[p.tier]}</strong></td>
          <td>{p.keeper ? "GK" : "—"}</td>
        </tr>)}</tbody>
      </table>
    </ListViewport>
  </section>;
}
