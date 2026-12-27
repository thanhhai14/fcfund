"use client";

import { Children, isValidElement, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "./icon";
import { Disclosure } from "./disclosure";

export type CollectionView = "list" | "card";
export type CollectionColumn = { id: string; label: string; required?: boolean; defaultVisible?: boolean };

export function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("vi").trim();
}

function shortMonth(value: string) {
  const [year, month] = value.split("-");
  return month && year ? `${month}/${year}` : "--/----";
}

export function CompactMonthInput({ name, value: initialValue, onChange, label }: { name: string; value: string; onChange?: (value: string) => void; label: string }) {
  const [value, setValue] = useState(initialValue);
  return <label className="compact-month-picker" title={label}>
    <span>{shortMonth(value)}</span>
    <input type="month" name={name} value={value} onClick={(event) => {
      try {
        event.currentTarget.showPicker();
      } catch {
        // Trình duyệt không hỗ trợ showPicker vẫn dùng bộ chọn native mặc định.
      }
    }} onChange={(event) => {
      setValue(event.target.value);
      onChange?.(event.target.value);
    }} aria-label={label} required />
  </label>;
}

function subscribeView(refresh: () => void) {
  const unsubscribe = subscribeCompact(refresh);
  window.addEventListener("storage", refresh);
  return () => {
    unsubscribe();
    window.removeEventListener("storage", refresh);
  };
}

export function CollectionPlaceholder() {
  return <div className="collection-placeholder" role="status" aria-label="Đang tải danh sách" />;
}

export function useResponsiveView(storageKey: string, allowToggle = true) {
  // Keep phone and desktop preferences independent. The old key was desktop-only.
  const [choices, setChoices] = useState<Record<string, CollectionView>>({});
  function preferenceKey() {
    return window.matchMedia(compactQuery).matches ? storageKey + ":compact" : storageKey;
  }
  function readView(): CollectionView {
    const key = preferenceKey();
    if (allowToggle) {
      if (choices[key]) return choices[key];
      try {
        const stored = localStorage.getItem(key);
        if (stored === "list" || stored === "card") return stored;
      } catch { /* Private browsing can disable storage. */ }
    }
    return key === storageKey ? "list" : "card";
  }
  const view = useSyncExternalStore<CollectionView | undefined>(subscribeView, readView, () => undefined);
  function setView(next: CollectionView) {
    if (!allowToggle) return;
    const key = preferenceKey();
    setChoices(previous => ({ ...previous, [key]: next }));
    try { localStorage.setItem(key, next); } catch { /* Keep the in-memory choice. */ }
  }
  return [view, setView] as const;
}

export function useColumnVisibility(storageKey: string, columns: CollectionColumn[]) {
  const [hidden, setHidden] = useState<string[]>([]);
  const defaultHidden = JSON.stringify(columns.filter((column) => column.defaultVisible === false && !column.required).map((column) => column.id));

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const stored = window.localStorage.getItem(storageKey);
      if (stored) {
        try { setHidden(JSON.parse(stored)); } catch { setHidden([]); }
      } else setHidden(JSON.parse(defaultHidden));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [defaultHidden, storageKey]);

  function toggle(id: string) {
    const column = columns.find((item) => item.id === id);
    if (!column || column.required) return;
    setHidden((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  }

  return { hidden, isVisible: (id: string) => !hidden.includes(id), toggle };
}

export function ColumnVisibilityMenu({ columns, hidden, onToggle }: { columns: CollectionColumn[]; hidden: string[]; onToggle: (id: string) => void }) {
  return <Disclosure label={<><Icon name="columns" /><span>Cột hiển thị</span></>} triggerTooltip="Cột hiển thị" className="column-visibility-disclosure">
    <div className="column-visibility-menu">
      <strong>Chọn cột hiển thị</strong>
      {columns.map((column) => <label key={column.id}><input type="checkbox" checked={!hidden.includes(column.id)} disabled={column.required} onChange={() => onToggle(column.id)} />{column.label}{column.required && <small>Bắt buộc</small>}</label>)}
    </div>
  </Disclosure>;
}

const compactQuery = "(max-width: 1024px)";
function subscribeCompact(refresh: () => void) {
  const query = window.matchMedia(compactQuery);
  query.addEventListener("change", refresh);
  return () => query.removeEventListener("change", refresh);
}

function ToolbarFilters({ children, count }: { children: React.ReactNode; count: number }) {
  const compact = useSyncExternalStore(subscribeCompact, () => window.matchMedia(compactQuery).matches, () => false);
  const items = Children.toArray(children);
  const filters = items.filter(item => isValidElement<{ "aria-label"?: string }>(item)
    && item.type === "select" && item.props["aria-label"] !== "Sắp xếp");
  if (!compact || filters.length < 2) return children;
  const active = filters.filter(item => isValidElement<{ value?: string }>(item)
    && item.props.value && item.props.value !== "ALL").length;
  return <>
    <Disclosure className="toolbar-filters" label={`Bộ lọc${active ? " (" + active + ")" : ""}`}>
      <div className="form-stack">
        {filters.map(item => isValidElement<{ "aria-label"?: string }>(item) &&
          <label key={item.key}>{item.props["aria-label"]}{item}</label>)}
        <button type="button" className="button primary"
          onClick={event => event.currentTarget.closest("dialog")?.close()}>Xem {count} kết quả</button>
      </div>
    </Disclosure>
    {items.filter(item => !filters.includes(item))}
  </>;
}

export function CollectionToolbar({
  query,
  onQueryChange,
  placeholder = "Tìm kiếm...",
  count,
  countLabel,
  viewActions,
  children,
  view,
  onViewChange,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  placeholder?: string;
  count: number;
  countLabel?: string;
  viewActions?: React.ReactNode;
  children?: React.ReactNode;
  view?: CollectionView;
  onViewChange?: (view: CollectionView) => void;
}) {
  const search = useRef<HTMLInputElement>(null);
  const compact = useSyncExternalStore(subscribeCompact, () => window.matchMedia(compactQuery).matches, () => false);
  const items = Children.toArray(children);
  const columns = compact && onViewChange
    ? items.find(item => isValidElement(item) && item.type === ColumnVisibilityMenu)
    : undefined;
  return (
    <div className="collection-toolbar-shell">
      <div className="collection-toolbar">
        <div className="collection-search" role="search">
          <Icon name="search" />
          <input ref={search} aria-label={placeholder} value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder={placeholder} />
          {query && <button type="button" aria-label="Xóa tìm kiếm" onClick={() => {
            onQueryChange("");
            search.current?.focus();
          }}>×</button>}
        </div>
        <div className="collection-filters"><ToolbarFilters count={count}>{items.filter(item => item !== columns)}</ToolbarFilters></div>
        <span className="collection-count" role="status">{countLabel ?? `${count} kết quả`}</span>
        {viewActions}
        {view && onViewChange && (
          <div className="view-actions">
            {columns}
            <div className="view-toggle" role="group" aria-label="Kiểu hiển thị">
              <button type="button" aria-label="Danh sách" aria-pressed={view === "list"} onClick={() => onViewChange("list")} title="Danh sách"><Icon name="list" /></button>
              <button type="button" aria-label="Thẻ" aria-pressed={view === "card"} onClick={() => onViewChange("card")} title="Thẻ"><Icon name="grid" /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
