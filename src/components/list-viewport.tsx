"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function ListViewport({ className, children, followPage = false }: { className: string; children: ReactNode; followPage?: boolean }) {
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
  // The horizontal scroller prevents native sticky from following document scroll.
  // Move the real thead so column sizes and horizontal movement stay in sync.
  useEffect(() => {
    if (!followPage) return;
    const el = ref.current!;
    const pin = el.closest("main")?.querySelector<HTMLElement>(".finance-pin");
    const head = el.querySelector("thead");
    if (!pin || !head) return;
    function align() {
      const box = el.getBoundingClientRect();
      const offset = Math.min(pin!.getBoundingClientRect().bottom - box.top, box.height - head!.offsetHeight);
      head!.style.transform = offset > 0 ? `translateY(${offset}px)` : "";
    }
    const observer = new ResizeObserver(align);
    for (const node of [pin, el, head]) observer.observe(node);
    window.addEventListener("scroll", align, { passive: true });
    align();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", align);
      head.style.transform = "";
    };
  }, [followPage]);
  return <div className="list-frame" data-page-scroll={followPage || undefined}><div ref={ref} className={className}>{children}</div></div>;
}
