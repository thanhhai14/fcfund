"use client";

import { useState } from "react";
import Form from "next/form";
import Link from "next/link";
import { calendarMonth } from "@/lib/match-calendar";
import { CompactMonthInput } from "./collection-controls";
import { PendingButton } from "./mutation-form";
import { Disclosure } from "./disclosure";
import { CopyPublicLinkButton } from "./copy-public-link-button";
import { Icon } from "./icon";
import type { awardPeriod } from "@/lib/monthly-awards";

export function AwardControls({ range, path }: { range: ReturnType<typeof awardPeriod>; path: string }) {
  const [mode, setMode] = useState(range.period);
  return <Form action={path} className="honor-controls">
    <select name="period" aria-label="Kỳ vinh danh" value={mode} onChange={e => setMode(e.target.value)}>
      <option value="month">Theo tháng</option>
      <option value="range">Khoảng tháng</option>
      <option value="year">Theo năm</option>
    </select>
    <div className={mode === "month" ? "month-controls month-navigator" : "honor-dates"}>
      {mode === "month" && <Link href={path + "?month=" + calendarMonth(range.from, -1).month} aria-label="Tháng trước">‹</Link>}
      {mode === "year" ? <input type="number" name="year" defaultValue={range.from.slice(0,4)} min={1000} max={9999} required aria-label="Năm" /> :
        mode === "range" ? <>
          <CompactMonthInput name="from" value={range.from} label="Từ tháng" />
          <span aria-hidden="true">→</span>
          <CompactMonthInput name="to" value={range.to} label="Đến tháng" />
        </> : <CompactMonthInput name="month" value={range.from} label="Tháng vinh danh" />}
      {mode === "month" && <Link href={path + "?month=" + calendarMonth(range.from, 1).month} aria-label="Tháng sau">›</Link>}
      <PendingButton className="button primary report-view-button" pendingLabel="Tải…">Xem</PendingButton>
    </div>
  </Form>;
}

export function AwardShare({ path }: { path: string }) {
  const [error, setError] = useState("");
  return <Disclosure className="balance-share" triggerTooltip="Chia sẻ Bảng Vinh Danh" label={<Icon name="share" />}>
    <div className="form-stack">
      <strong>Bảng Vinh Danh công khai</strong>
      <p>Người xem có thể đổi kỳ và xem số lần phạt, không thấy số tiền hay vị trí cá nhân của bạn.</p>
      <CopyPublicLinkButton path={path} />
      <button type="button" className="button primary" onClick={async () => {
        try {
          if (!navigator.share) return setError("Thiết bị không hỗ trợ chia sẻ. Hãy sao chép liên kết.");
          await navigator.share({ title: "Bảng Vinh Danh", url: new URL(path, location.origin).href });
        } catch (e) {
          if (!(e instanceof DOMException && e.name === "AbortError")) setError("Hãy dùng Sao chép liên kết.");
        }
      }}>Chia sẻ qua ứng dụng</button>
      <a className="button secondary" href={path} target="_blank" rel="noopener noreferrer">Xem bản công khai</a>
      {error && <small role="status">{error}</small>}
    </div>
  </Disclosure>;
}
