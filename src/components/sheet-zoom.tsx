"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

type Point = { x: number; y: number };
function gesture(points: Map<number, Point>) {
  const [a, b] = [...points.values()];
  return b ? { x: (a.x+b.x)/2, y: (a.y+b.y)/2, distance: Math.hypot(a.x-b.x, a.y-b.y) }
    : { ...a, distance: 0 };
}

export function SheetZoom({ children }: { children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const [percent, setPercent] = useState(100);
  const control = useRef<(factor: number) => void>(() => {});

  useLayoutEffect(() => {
    const box = viewport.current!;
    const layer = plane.current!;
    const sheet = layer.firstElementChild as HTMLElement;
    const pointers = new Map<number, Point>();
    let scale = 1;
    let x = 0, y = 0;
    let lastTap = 0;
    let start: Point | null = null;
    const fit = () => box.clientWidth / sheet.scrollWidth;
    function render() {
      const width = sheet.scrollWidth * scale;
      const height = sheet.scrollHeight * scale;
      x = width < box.clientWidth ? (box.clientWidth-width)/2 : Math.min(0, Math.max(box.clientWidth-width, x));
      y = Math.min(0, Math.max(box.clientHeight-height, y));
      layer.style.transform = `translate3d(${x}px,${y}px,0) scale(${scale})`;
      setPercent(Math.round(scale * 100));
    }
    function reset() {
      scale = Math.min(1, fit());
      x = y = 0;
      render();
    }
    function zoom(factor: number, from: Point, to = from) {
      const next = Math.min(5, Math.max(Math.min(.25, fit()), scale * factor));
      x = to.x - (from.x - x) * next / scale;
      y = to.y - (from.y - y) * next / scale;
      scale = next;
      render();
    }
    control.current = factor => factor ? zoom(factor, { x: box.clientWidth/2, y: box.clientHeight/2 }) : reset();
    function point(event: MouseEvent) {
      const rect = box.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }
    function wheel(event: WheelEvent) {
      event.preventDefault();
      zoom(Math.exp(-event.deltaY * .002), point(event));
    }
    function down(event: PointerEvent) {
      if (event.button !== 0) return;
      box.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, point(event));
      start = pointers.size === 1 ? point(event) : null;
    }
    function move(event: PointerEvent) {
      if (!pointers.has(event.pointerId)) return;
      const before = gesture(pointers);
      pointers.set(event.pointerId, point(event));
      const after = gesture(pointers);
      if (start && Math.hypot(start.x-after.x, start.y-after.y) > 6) start = null;
      zoom(before.distance && after.distance ? after.distance/before.distance : 1, before, after);
    }
    function up(event: PointerEvent) {
      if (!pointers.delete(event.pointerId)) return;
      const now = performance.now();
      if (start && event.type === "pointerup") {
        if (lastTap && now-lastTap < 320) {
          if (scale > Math.min(1, fit()) * 1.4) reset();
          else zoom(Math.max(2, 1/scale), point(event));
          lastTap = 0;
        } else lastTap = now;
      } else lastTap = 0;
      start = null;
    }
    function keyboard(e: KeyboardEvent) {
      const delta = { ArrowUp: [0,80], ArrowDown: [0,-80], ArrowLeft: [80,0], ArrowRight: [-80,0] }[e.key];
      if (!delta) return;
      e.preventDefault();
      x += delta[0]; y += delta[1]; render();
    }
    reset();
    const observer = new ResizeObserver(reset);
    observer.observe(box);
    box.addEventListener("wheel", wheel, { passive: false });
    box.addEventListener("pointerdown", down);
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", up);
    box.addEventListener("keydown", keyboard);
    return () => {
      observer.disconnect();
      box.removeEventListener("wheel", wheel);
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", up);
      box.removeEventListener("pointercancel", up);
      box.removeEventListener("keydown", keyboard);
    };
  }, []);

  return <>
    <div ref={viewport} className="sheet-viewport" tabIndex={0} aria-label="Kéo để di chuyển, chụm hai ngón hoặc cuộn chuột để thu phóng">
      <div ref={plane} className="sheet-plane">{children}</div>
    </div>
    <div className="sheet-zoom">
      <button type="button" aria-label="Thu nhỏ" onClick={() => control.current(.8)}>−</button>
      <output>{percent}%</output>
      <button type="button" aria-label="Phóng to" onClick={() => control.current(1.25)}>+</button>
      <button type="button" onClick={() => control.current(0)}>Vừa chiều rộng</button>
    </div>
  </>;
}
