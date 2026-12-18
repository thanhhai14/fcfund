"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";

export function Viewer({ path, revision, complete, sections }: {
  path: string; revision: number; complete: boolean; sections: Record<string, ReactNode>;
}) {
  const router = useRouter();
  const [tab, setTab] = useState("Tổng quan");
  const current = sections[tab] ? tab : tab === "Thành viên" && sections["Đội hình"] ? "Đội hình" : "Tổng quan";
  const [pending, start] = useTransition();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      if (document.hidden) return;
      try {
        const response = await fetch(path + "/revision", { cache: "no-store", signal: controller.signal });
        if (response.status === 404) return window.location.reload();
        if (!response.ok) throw new Error();
        const data = await response.json();
        setOffline(false);
        if (data.revision !== revision) start(() => router.refresh());
      } catch { if (!controller.signal.aborted) setOffline(true); }
    }
    const timer = setInterval(check, complete ? 120000 : 30000);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [path, revision, complete, router]);
  return <>
    <nav className="cup-tabs" aria-label="Thông tin giải">
      {Object.keys(sections).map(name => <button key={name} aria-pressed={current === name} onClick={() => setTab(name)}>{name}</button>)}
      <button disabled={pending} onClick={() => start(() => router.refresh())}>{pending ? "Đang tải…" : "↻ Làm mới"}</button>
    </nav>
    {offline && <p role="status">Chưa thể cập nhật. Đang hiển thị dữ liệu lần trước.</p>}
    {sections[current]}
  </>;
}
