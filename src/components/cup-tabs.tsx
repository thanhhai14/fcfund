"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icon";

export function CupTabs({ children, refresh, pending, label = "Thông tin giải" }: {
  children: ReactNode; refresh?: () => void; pending?: boolean; label?: string;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const [sources, setSources] = useState<HTMLButtonElement[]>([]);
  // Exporters stay beside their tables, including inside collapsible sections.
  useLayoutEffect(() => {
    const cup = bar.current?.closest(".cup");
    if (!cup) return;
    function sync() {
      const list = Array.from(cup!.querySelectorAll<HTMLButtonElement>("button[data-cup-photo]"))
        .filter(b => !b.disabled && !b.closest("details:not([open])"));
      setSources(old => old.length === list.length && old.every((b,i) => b === list[i]) ? old : list);
    }
    const observer = new MutationObserver(sync);
    observer.observe(cup, { childList: true, subtree: true, attributeFilter: ["open", "disabled"] });
    sync();
    return () => observer.disconnect();
  }, []);
  const style = "button secondary small report-export-icon-button list-camera";
  const title = "Xem danh sách dạng ảnh";
  return <div className="cup-tab-bar" ref={bar}>
    <nav className="cup-tabs" aria-label={label}>{children}</nav>
    {sources.length === 1 && <button type="button" className={style} title={title} aria-label={title}
      onClick={() => sources[0].click()}><Icon name="camera" /></button>}
    {sources.length > 1 && <label className={style} title={title}>
      <Icon name="camera" />
      <select aria-label={title} value="" onChange={event => sources[Number(event.target.value)]?.click()}>
        <option value="" disabled>Chọn danh sách</option>
        {sources.map((button,i) => <option key={i} value={i}>{button.dataset.cupPhoto}</option>)}
      </select>
    </label>}
    {refresh && <button type="button" className={style} disabled={pending} aria-label="Làm mới" title="Làm mới"
      aria-busy={pending} onClick={refresh}><Icon name="refresh" /></button>}
  </div>;
}
