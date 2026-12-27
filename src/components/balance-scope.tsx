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

export function MonthlyShare({ month, label }: { month: string; label: string }) {
  const path = "/public/report?tab=monthly&month=" + month;
  const [error, setError] = useState("");
  async function share() {
    try {
      const url = new URL(path, window.location.origin).href;
      if (navigator.share) await navigator.share({ title: "Phát sinh " + label, url });
      else {
        await navigator.clipboard.writeText(url);
        setError("Đã sao chép liên kết.");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setError("Không thể chia sẻ. Hãy sao chép liên kết từ trang xem trước.");
    }
  }
  return <Disclosure label={<Icon name="share" />} triggerTooltip="Chia sẻ phát sinh theo tháng" className="balance-share">
    <div className="form-stack">
      <strong>Phát sinh {label}</strong>
      <p>Ai có liên kết đều xem được toàn đội và có thể đổi tháng. Liên kết không áp dụng bộ lọc hoặc cột ẩn của bạn.</p>
      <CopyPublicLinkButton path={path} />
      <button type="button" className="button primary" onClick={share}>Chia sẻ qua ứng dụng</button>
      <a className="button secondary" href={path} target="_blank" rel="noopener noreferrer">Xem trước trang công khai</a>
      {error && <small role="status">{error}</small>}
    </div>
  </Disclosure>;
}
