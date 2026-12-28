"use client";

import { PagePin } from "@/components/page-pin";
import { Children, useMemo, useState, type ReactNode } from "react";
import { CollectionToolbar, normalizeSearch } from "./collection-controls";
import { CompactDateRangeFilter } from "./compact-date-range-filter";
import { Icon } from "./icon";
import { MatchCalendar, type CalendarCup } from "./match-calendar";
import { formatDate } from "@/lib/format";

const statuses = {
  OPEN: "Chưa chia đội", TEAM_DRAFT: "Đội hình nháp", TEAM_CONFIRMED: "Đã chốt đội",
  RESULT_RECORDED: "Đã có kết quả", CANCELLED: "Đã hủy",
};

type Match = { date: string; note: string | null; status: keyof typeof statuses; count: number };

export function MatchCollection({ header, items, today, children, cups, hiddenOnly }: {
  header: ReactNode; items: Match[]; cups: CalendarCup[]; hiddenOnly: boolean; today: string; children: ReactNode;
}) {
  const [calendar, setCalendar] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [sort, setSort] = useState("newest");
  const [range, setRange] = useState({ dateFrom: "", dateTo: "" });
  const cards = Children.toArray(children);
  const indices = useMemo(() => {
    const search = normalizeSearch(query);
    return items.map((_, i) => i).filter(i => {
      const m = items[i];
      return (status === "ALL" || m.status === status)
        && (!range.dateFrom || m.date >= range.dateFrom)
        && (!range.dateTo || m.date <= range.dateTo)
        && normalizeSearch([m.note, m.date, formatDate(m.date), statuses[m.status]].join(" ")).includes(search);
    }).sort((a, b) => sort === "players" ? items[b].count - items[a].count : sort === "oldest" ? b - a : a - b);
  }, [items, query, range, sort, status]);

  const toggle = !hiddenOnly && <div className="view-actions">
    <div className="view-toggle" role="group" aria-label="Kiểu hiển thị">
      <button type="button" title="Danh sách" aria-label="Danh sách" aria-pressed={!calendar} onClick={() => setCalendar(false)}><Icon name="list" /></button>
      <button type="button" title="Lịch thi đấu" aria-label="Lịch thi đấu" aria-pressed={calendar} onClick={() => setCalendar(true)}><Icon name="calendar" /></button>
    </div>
  </div>;
  if (calendar) return <MatchCalendar header={header} today={today} items={items} cards={cards} cups={cups} toggle={toggle} />;
  return <>
    <PagePin>
      {header}
      <CollectionToolbar viewActions={toggle} query={query} onQueryChange={setQuery} placeholder="Tìm ngày đấu, sân hoặc ghi chú…"
        count={indices.length} countLabel={`${indices.length} trận`}>
        <CompactDateRangeFilter {...range} today={today} onChange={setRange} heading="Lọc theo ngày thi đấu" />
        <select aria-label="Trạng thái trận" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="ALL">Mọi trạng thái</option>
          {Object.entries(statuses).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select aria-label="Sắp xếp" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option>
          <option value="players">Đông người nhất</option>
        </select>
      </CollectionToolbar>
    </PagePin>
    <section className="match-grid">
      {indices.map(i => cards[i])}
      {!indices.length && <p className="panel collection-empty">{items.length ? "Không tìm thấy trận phù hợp." : "Chưa có trận nào. Tạo trận đầu tiên để ghi người tham gia và khoản thu lẻ."}</p>}
    </section>
  </>;
}
