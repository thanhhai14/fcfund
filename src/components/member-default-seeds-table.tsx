"use client";

import { ReportImageExporter } from "@/components/report-image-exporter";
import { ListViewport } from "@/components/list-viewport";
import { useState } from "react";
import { formatDate, formatDateTime } from "@/lib/format";
import { isActiveSeedTier, SEED_WEIGHT } from "@/lib/seed-tier";
import { compareDefaultSeedRows, defaultSeedPendingChanges, getDefaultSeedEdit, initialDefaultSeed,
  type DefaultSeedEdit, type DefaultSeedReviewRow } from "@/lib/default-seed-review";
import { CollectionToolbar, normalizeSearch } from "./collection-controls";
import { MemberIdentity } from "./member-identity";
import { MutationForm, SubmitButton } from "./mutation-form";
import { SeedTierSelect } from "./seed-tier-select";

type Row = DefaultSeedReviewRow & { avatarVersion: number | null; suggestedOn: string | null; updatedBy: string | null };

export function MemberDefaultSeedsTable({ rows, action, locked }: {
  locked: boolean;
  rows: Row[];
  action: (formData: FormData) => Promise<{ ok: boolean; message: string }>;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [edits, setEdits] = useState<Record<string, DefaultSeedEdit>>({});
  const picked = (row: Row) => {
    const edit = getDefaultSeedEdit(row, edits[row.id]);
    return edit ? edit.tier : initialDefaultSeed(row);
  };
  const search = normalizeSearch(query);
  const visible = rows.filter((row) => (!search || normalizeSearch(row.name).includes(search))
    && (filter === "ALL" || !row.tier)).sort(compareDefaultSeedRows);
  const changes = defaultSeedPendingChanges(rows, edits);

  return <section className="panel">
    <p className="panel-note">{locked ? "Hạt giống đang khóa đến khi tổng kết bình chọn." : "Gợi ý từ trận gần nhất chưa có hiệu lực cho đến khi lưu. Lưu áp dụng cho cả thay đổi đang bị ẩn bởi bộ lọc."}</p>
    <MutationForm action={action} className="form-stack">
      <CollectionToolbar photo={<ReportImageExporter source="table" title="Seed mặc định" disabled={!visible.length} subtitle={(changes.length > 0 || visible.some(row => !row.tier) ? "Bản nháp · " : "") + visible.length + " thành viên"} />} query={query} onQueryChange={setQuery} placeholder="Tìm thành viên..." count={visible.length}>
        <select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Lọc Seed mặc định">
          <option value="ALL">Mọi Seed</option>
          <option value="MISSING">Chưa có Seed đã lưu</option>
        </select>
      </CollectionToolbar>
      <input type="hidden" name="changes" value={JSON.stringify(changes)} />
      {visible.length ? <ListViewport className="seed-table-wrap">
        <table className="seed-table member-default-seeds-table">
          <thead><tr><th scope="col">Thành viên</th><th scope="col">Seed mặc định</th><th scope="col">Nguồn / Cập nhật</th></tr></thead>
          <tbody>{visible.map((row) => {
            const tier = picked(row);
            return <tr key={row.id} data-seed-tier={tier ? 8 - SEED_WEIGHT[tier] : undefined} className={tier ? undefined : "missing-seed"}>
              <td><MemberIdentity memberId={row.id} name={row.name} avatarVersion={row.avatarVersion} compact secondary={<span className="seed-update">{row.updatedAt ? <>{row.updatedBy ?? "Đã lưu"}<br />{formatDateTime(row.updatedAt)}</> : row.suggestedOn ? <>Gợi ý · chưa lưu<br />Trận {formatDate(row.suggestedOn)}</> : "Chưa có Seed"}</span>} /></td>
              <td><SeedTierSelect disabled={locked} allowEmpty emptyLabel="Chưa có Seed" value={tier ?? ""} aria-label={`Seed mặc định của ${row.name}`}
                onChange={(event) => {
                  const value = event.target.value;
                  setEdits((current) => ({ ...current, [row.id]: { tier: isActiveSeedTier(value) ? value : null, revision: row.updatedAt } }));
                }} /></td>
              <td>{row.updatedAt ? <>
                <strong>{row.updatedBy ?? "Đã lưu"}</strong><small>{formatDateTime(row.updatedAt)}</small>
              </> : row.suggestedOn ? <>
                <strong>Gợi ý · chưa lưu</strong><small>Trận {formatDate(row.suggestedOn)}</small>
              </> : <small>Chưa có Seed</small>}</td>
            </tr>;
          })}</tbody>
        </table>
      </ListViewport> : <p className="collection-empty">Không tìm thấy thành viên phù hợp.</p>}
      <div className="form-actions"><SubmitButton disabled={locked || !changes.length} pendingLabel="Đang lưu…">
        Lưu thay đổi{changes.length ? ` (${changes.length})` : ""}
      </SubmitButton></div>
    </MutationForm>
  </section>;
}
