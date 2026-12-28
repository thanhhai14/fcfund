"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

function hoverPosition(event: PointerEvent<HTMLButtonElement>) {
  const { clientX: x, clientY: y } = event;
  const { clientWidth, clientHeight } = document.documentElement;
  const margin = 12;
  const gap = 16;
  const right = clientWidth - x - gap - margin;
  const left = x - gap - margin;
  const thumb = event.currentTarget.querySelector("img");
  const ratio = thumb?.naturalWidth && thumb.naturalHeight ? thumb.naturalWidth / thumb.naturalHeight : 1;
  const width = Math.max(0, Math.min(521, Math.max(left, right), (clientHeight - 2 * margin) * ratio));
  const height = width / ratio;
  return {
    width, height,
    left: right >= width ? x + gap : x - gap - width,
    top: Math.max(margin, Math.min(y - height / 2, clientHeight - margin - height)),
  };
}

export function AvatarPreview({ src, name, children }: { src: string; name: string; children: ReactNode }) {
  const [mode, setMode] = useState<ReturnType<typeof hoverPosition> | "modal" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const hovering = mode !== null && mode !== "modal";
  const modal = mode === "modal";
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (modal) dialog.current?.showModal();
  }, [modal]);

  useEffect(() => {
    if (!hovering) return;
    const close = () => setMode(null);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("keydown", escape);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [hovering]);

  const label = "Ảnh đại diện của " + name;
  // eslint-disable-next-line @next/next/no-img-element
  const image = <img src={src} alt={label} onError={() => setMode(null)} />;
  return <>
    <button type="button" className="avatar-preview-trigger" aria-label={"Xem ảnh của " + name} aria-haspopup="dialog"
      onPointerEnter={event => {
        if (event.pointerType !== "mouse" || modal) return;
        const position = hoverPosition(event);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setMode(position), 220);
      }}
      onPointerMove={event => {
        if (hovering && event.pointerType === "mouse") setMode(hoverPosition(event));
      }}
      onPointerLeave={() => { clearTimeout(timer.current); setMode(current => current === "modal" ? current : null); }}
      onClick={() => { clearTimeout(timer.current); setMode("modal"); }}>
      {children}
    </button>
    {mode && createPortal(mode === "modal" ?
      <dialog className="avatar-preview-dialog" aria-label={label} ref={dialog}
        onClose={() => setMode(null)} onClick={event => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}>
        {image}
        <button type="button" aria-label="Đóng ảnh" onClick={() => dialog.current?.close()}>×</button>
      </dialog> :
      <div className="avatar-preview-hover" style={mode} aria-hidden="true">{image}</div>, document.body)}
  </>;
}
