"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function PagePin({ children, finance = false }: { children: ReactNode; finance?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const pin = ref.current!;
    const root = document.documentElement;
    const measure = () => {
      pin.style.setProperty("--pin-height", pin.offsetHeight + "px");
      root.style.scrollPaddingTop = Math.max(0, pin.offsetHeight + parseFloat(getComputedStyle(pin).top)) + (finance ? 48 : 0) + "px";
    };
    const observer = new ResizeObserver(measure);
    observer.observe(pin);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      root.style.removeProperty("scroll-padding-top");
    };
  }, [finance]);
  return <div ref={ref} className={finance ? "page-pin finance-pin" : "page-pin"}>{children}</div>;
}
