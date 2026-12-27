"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { normalizeSearch } from "./collection-controls";
import { Icon } from "./icon";
import { MemberIdentity } from "./member-identity";

export type MemberSelectOption = {
  id: string;
  name: string;
  code?: string | null;
  phone?: string | null;
  avatarVersion?: number | string | Date | null;
};

export function SearchableMemberSelect({
  name,
  options,
  label = "Thành viên",
  placeholder = "Nhập tên thành viên...",
  emptyLabel,
  defaultValue = "",
  required = false,
  onSelectionChange,
}: {
  name: string;
  options: MemberSelectOption[];
  label?: string;
  placeholder?: string;
  emptyLabel?: string;
  defaultValue?: string;
  required?: boolean;
  onSelectionChange?: (id: string) => void;
}) {
  const initial = options.find((option) => option.id === defaultValue);
  const [selectedId, setSelectedId] = useState(initial?.id ?? "");
  const [query, setQuery] = useState(initial?.name ?? "");
  const [open, setOpen] = useState(false);
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(-1);
  const selected = options.find(option => option.id === selectedId);
  const visible = useMemo(() => {
    const search = normalizeSearch(query);
    const matches = options.filter(option => !search ||
      normalizeSearch([option.name, option.code, option.phone].join(" ")).includes(search));
    return emptyLabel && !search ? [{ id: "", name: emptyLabel } as MemberSelectOption, ...matches] : matches;
  }, [options, query, emptyLabel]);

  useEffect(() => {
    inputRef.current?.setCustomValidity(!selected && query
      ? "Hãy chọn thành viên trong danh sách hoặc xóa nội dung tìm kiếm." : "");
  }, [query, selected]);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useEffect(() => {
    if (open && active >= 0) document.getElementById(id + "-" + active)?.scrollIntoView({ block: "nearest" });
  }, [id, active, open]);

  function choose(option: MemberSelectOption) {
    setSelectedId(option.id);
    onSelectionChange?.(option.id);
    setQuery(option.id ? option.name : "");
    inputRef.current?.focus({ preventScroll: true });
    setActive(-1);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className="member-combobox" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <label htmlFor={id}>{label}</label>
      <input type="hidden" name={name} value={selected?.id ?? ""} />
      <span className="combobox-input">
        <Icon name="search" />
        <input id={id} role="combobox" aria-expanded={open} aria-autocomplete="list"
          aria-controls={open ? id + "-options" : undefined}
          aria-activedescendant={open && visible[active] ? id + "-" + active : undefined}
          ref={inputRef} value={query} placeholder={placeholder} autoComplete="off"
          required={required}
          onChange={event => { setQuery(event.target.value); setSelectedId(""); onSelectionChange?.(""); setActive(-1); setOpen(true); }}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              const last = visible.length - 1;
              setActive(event.key === "ArrowDown" ? (active >= last ? 0 : active + 1) : (active <= 0 ? last : active - 1));
            } else if (open && event.key === "Enter") {
              event.preventDefault();
              if (visible[active]) choose(visible[active]);
            } else if (open && event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
              setActive(-1);
            }
          }} />
        {query && <button type="button" aria-label="Xóa thành viên" onClick={() => {
          choose({ id: "", name: "" });
          setOpen(true);
        }}>×</button>}
      </span>
      {open && <div className="combobox-menu">
        <div role="listbox" aria-label={label} id={id + "-options"}>
          {visible.map((option, index) => (
            <button type="button" key={option.id} tabIndex={-1} id={id + "-" + index}
              role="option" aria-selected={selectedId === option.id} data-active={active === index}
              onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>
              {option.id ? <MemberIdentity memberId={option.id} name={option.name}
                avatarVersion={option.avatarVersion} secondary={option.phone ?? option.code} compact /> : <b>{option.name}</b>}
            </button>
          ))}
        </div>
        <em role="status">{visible.length ? `${visible.length} lựa chọn` : "Không tìm thấy thành viên."}</em>
      </div>}
    </div>
  );
}
