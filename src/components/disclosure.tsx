"use client";

import { useEffect, useRef, useState } from "react";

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
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(defaultOpen);

  function close() {
    detailsRef.current?.removeAttribute("open");
    setOpen(false);
  }

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const details = detailsRef.current;
      if (details?.open && event.target instanceof Node && !details.contains(event.target)) close();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && detailsRef.current?.open) close();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <details
      ref={detailsRef}
      open={open}
      className={`disclosure ${className ?? ""}`}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary aria-label={triggerTooltip}>
        {label}
        {triggerTooltip && <span className="disclosure-trigger-tooltip" aria-hidden="true">{triggerTooltip}</span>}
      </summary>
      {open && <button type="button" className="disclosure-backdrop" onClick={close} aria-label="Đóng cửa sổ" />}
      <div className="disclosure-content">
        <button type="button" className="disclosure-close" onClick={close} aria-label="Đóng">×</button>
        {children}
      </div>
    </details>
  );
}
