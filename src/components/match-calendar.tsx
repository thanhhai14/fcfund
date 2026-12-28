import { PagePin } from "@/components/page-pin";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { calendarMonth } from "@/lib/match-calendar";
import { formatDate } from "@/lib/format";
import { Icon } from "./icon";

export type CalendarCup = { id: string; title: string; date: string };

export function MatchCalendar({ header, today, items, cards, cups, toggle }: {
  header: ReactNode; today: string; items: { date: string; status: string }[]; cards: ReactNode[];
  cups: CalendarCup[]; toggle: ReactNode;
}) {
  const [selected, select] = useState(today);
  const { month, offset, days } = calendarMonth(selected);
  const games = new Map<string, number[]>();
  items.forEach((item, i) => {
    if (item.status === "CANCELLED") return;
    if (!games.has(item.date)) games.set(item.date, []);
    games.get(item.date)!.push(i);
  });
  const openings = new Map<string, CalendarCup[]>();
  for (const cup of cups) {
    if (!openings.has(cup.date)) openings.set(cup.date, []);
    openings.get(cup.date)!.push(cup);
  }
  const hasEvent = (date: string) => games.has(date) || openings.has(date);
  function move(delta: number) {
    const next = calendarMonth(selected, delta);
    select(next.days.find(hasEvent) ?? next.days[0]);
  }
  return <>
    <PagePin>
      {header}
      <div className="panel match-calendar">
        <header><h2>Lịch thi đấu</h2>{toggle}</header>
      </div>
    </PagePin>
    <section className="panel match-calendar" aria-label="Lịch thi đấu">
      <div className="calendar-nav">
        <button type="button" aria-label="Tháng trước" onClick={() => move(-1)}>‹</button>
        <strong aria-live="polite">Tháng {month.slice(5)}/{month.slice(0,4)}</strong>
        <button type="button" aria-label="Tháng sau" onClick={() => move(1)}>›</button>
        <button type="button" onClick={() => select(today)}>Hôm nay</button>
      </div>
      <div className="calendar-days">
        {["T2","T3","T4","T5","T6","T7","CN"].map(day => <small key={day}>{day}</small>)}
        {days.map((date, i) => {
          const count = games.get(date)?.length ?? 0;
          const cupCount = openings.get(date)?.length ?? 0;
          return <button type="button" key={date} style={i === 0 ? {gridColumnStart: offset + 1} : undefined}
            aria-label={formatDate(date) + ", " + count + " trận, " + cupCount + " giải khai mạc"}
            aria-current={date === today ? "date" : undefined}
            aria-pressed={selected === date} onClick={() => select(date)}>
            {i + 1}
            <span>{count > 0 && <Icon name="futbol" />}{cupCount > 0 && <Icon name="trophy" />}</span>
          </button>;
        })}
      </div>
      <footer><span><Icon name="futbol" /> Trận đấu</span><span><Icon name="trophy" /> Khai mạc giải</span></footer>
    </section>
    <section className="match-grid">
      <h2 className="calendar-date" aria-live="polite">{formatDate(selected)}{selected === today && " · Hôm nay"}</h2>
      {openings.get(selected)?.map(cup => <Link className="panel calendar-cup" key={cup.id} href={"/tournaments/" + cup.id}>
        <Icon name="trophy" /><span><small>Khai mạc giải</small>{cup.title}</span><span aria-hidden="true">→</span>
      </Link>)}
      {games.get(selected)?.map(i => cards[i])}
      {!hasEvent(selected) && <p className="panel collection-empty">Không có lịch thi đấu trong ngày này.</p>}
    </section>
  </>;
}
