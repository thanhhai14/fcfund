"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function ListViewport({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    function update() {
      el.classList.toggle("more-columns", el.scrollWidth - el.scrollLeft > el.clientWidth + 1);
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    el.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [children]);
  return <div className="list-frame"><div ref={ref} className={className}>{children}</div></div>;
}
