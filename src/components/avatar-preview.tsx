"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function AvatarPreview({ src, name, children }: { src: string; name: string; children: ReactNode }) {
  const [mode, setMode] = useState<"left" | "right" | "modal" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!mode) return;
    if (mode === "modal") {
      dialog.current?.showModal();
      return;
    }
    const close = () => setMode(null);
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("keydown", escape);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", close, true);
    };
  }, [mode]);

  const label = "Ảnh đại diện của " + name;
  // eslint-disable-next-line @next/next/no-img-element
  const image = <img src={src} alt={label} onError={() => setMode(null)} />;
  return <>
    <button type="button" className="avatar-preview-trigger" aria-label={"Xem ảnh của " + name} aria-haspopup="dialog"
      onPointerEnter={event => {
        if (event.pointerType === "mouse" && mode !== "modal")
          setMode(event.clientX < window.innerWidth / 2 ? "right" : "left");
      }}
      onPointerLeave={() => setMode(current => current === "modal" ? current : null)}
      onClick={() => setMode("modal")}>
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
      <div className={"avatar-preview-hover " + mode} aria-hidden="true">{image}</div>, document.body)}
  </>;
}
