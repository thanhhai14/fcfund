"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";

function Popover({ anchor, close, children, labelId }: {
  labelId: string;
  anchor: React.RefObject<HTMLElement | null>; close: () => void; children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = panel.current;
    const trigger = anchor.current;
    if (!node || !trigger) return;
    function place() {
      if (!node || !trigger) return;
      const rect = trigger.getBoundingClientRect();
      const x = Math.min(rect.left, document.documentElement.clientWidth - node.offsetWidth - 12);
      const below = innerHeight - rect.bottom - 8;
      const y = below >= node.offsetHeight || below >= rect.top
        ? Math.min(rect.bottom + 8, innerHeight - node.offsetHeight - 12)
        : rect.top - node.offsetHeight - 8;
      node.style.left = Math.max(12, x) + "px";
      node.style.top = Math.max(12, y) + "px";
    }
    function outside(event: PointerEvent) {
      if (!node?.contains(event.target as Node) && !trigger?.contains(event.target as Node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        close();
        trigger?.focus();
      }
    }
    node.showPopover?.();
    place();
    node.focus({ preventScroll: true });
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, close]);
  return <div className="ui-popover" ref={panel} popover="manual" tabIndex={-1} role="group"
    aria-labelledby={labelId} onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== anchor.current) close();
    }}>{children}</div>;
}

export function Disclosure({
  label,
  children,
  className,
  triggerTooltip,
  defaultOpen = false,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  triggerTooltip?: string;
  defaultOpen?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(defaultOpen);
  // Large lists can contain hundreds of forms. Mount on first use, then keep drafts.
  const [visited, setVisited] = useState(defaultOpen);
  const [popover, setPopover] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const filter = /column-visibility|compact-date-range|advanced-filters|toolbar-filters/.test(className ?? "");
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !popover) node.showModal();
    else if (node.open) node.close();
  }, [open, popover]);

  const dismiss = <button className="ui-dismiss" type="button" aria-label="Đóng" onClick={() => {
    close();
    trigger.current?.focus();
  }}>×</button>;
  return (
    <details open={open} className={`disclosure ${className ?? ""}`}
      onToggle={event => {
        const next = event.currentTarget.open;
        if (next) {
          setVisited(true);
          setPopover(filter && window.matchMedia("(min-width: 1025px)").matches);
        }
        setOpen(next);
      }}>
      <summary id={id} ref={trigger} aria-label={triggerTooltip} aria-haspopup={filter ? undefined : "dialog"}>
        {label}
        {triggerTooltip && <span className="disclosure-trigger-tooltip" aria-hidden="true">{triggerTooltip}</span>}
      </summary>
      {visited && (popover && open ? <Popover anchor={trigger} close={close} labelId={id}>
        {dismiss}{children}
      </Popover> : <dialog className={filter ? "ui-modal ui-sheet" : "ui-modal"} ref={dialog} aria-labelledby={id}
        onClose={event => {
          if (event.target === event.currentTarget) close();
        }} onClick={event => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}>
        <div className="ui-modal-body">
          <div className="ui-modal-bar"><strong>{triggerTooltip ?? label}</strong>{dismiss}</div>
          <div className="ui-modal-scroll">{children}</div>
        </div>
      </dialog>)}
    </details>
  );
}
