"use client";

import { useMemo, useState } from "react";
import { useColumnVisibility, type CollectionColumn } from "./collection-controls";
import { Disclosure } from "./disclosure";
import { CopyPublicLinkButton } from "./copy-public-link-button";
import { Icon } from "./icon";

// Reuse existing per-month choices. Shared links override local filters only for this visit.
export function useBalanceScope(key: string, definitions: CollectionColumn[], omitted?: string) {

  const [shared, setShared] = useState(() => omitted?.split(",").filter(Boolean));
  const types = definitions.filter(c => c.id.startsWith("cell:"));
  const columns = definitions.filter(c => !c.id.startsWith("cell:"));
  // Keep accounting filters on the original key; mobile layout has its own key.
  const layout = useColumnVisibility(key, columns);
  const accounting = useColumnVisibility(key, definitions, [], true);
  const stored = layout.compact ? layout : accounting;
  const excluded = shared ?? accounting.hidden;
  const hidden = useMemo(() => new Set(excluded.filter(id => id.startsWith("cell:"))), [excluded]);
  const omittedIds = types.filter(c => hidden.has(c.id)).map(c => c.id);
  function toggle(id: string) {
    if (!shared) return accounting.toggle(id);
    setShared(hidden.has(id) ? shared.filter(x => x !== id) : [...shared, id]);
  }
  const menu = types.length > 0 && <Disclosure className="balance-types advanced-filters-disclosure"
    label={<>Loại thu ({types.length - omittedIds.length}/{types.length})</>}>
    <div className="column-visibility-menu">
      <strong>Loại thu tính vào báo cáo</strong>
      <p>Chỉ thay đổi phát sinh trong kỳ. Tiền đã đóng và số dư trước kỳ được giữ nguyên.</p>
      {types.map(c => <label key={c.id}><input type="checkbox" checked={!hidden.has(c.id)} onChange={() => toggle(c.id)} />{c.label}</label>)}
    </div>
  </Disclosure>;
  return { columns, stored, hidden, menu, omittedIds };
}

export function BalanceShare({ period, fromMonth, toMonth, omitted }: {
  period: string; fromMonth: string; toMonth: string; omitted: string[];
}) {
  const params = new URLSearchParams({ tab: "balances", period, omit: omitted.join(",") || "none" });
  if (period === "range") { params.set("fromMonth", fromMonth); params.set("toMonth", toMonth); }
  return <Disclosure label={<Icon name="share" />} triggerTooltip="Chia sẻ báo cáo theo kỳ" className="balance-share">
    <div className="form-stack">
      <p>Liên kết công khai cho toàn đội, không giới hạn theo tên hoặc trạng thái công nợ đang lọc.</p>
      <CopyPublicLinkButton path={`/public/report?${params}`} label="Sao chép kỳ và loại thu đang xem" />
      <CopyPublicLinkButton path="/public/report?tab=balances&omit=none" label="Sao chép kỳ mới nhất · tất cả loại thu" />
    </div>
  </Disclosure>;
}
