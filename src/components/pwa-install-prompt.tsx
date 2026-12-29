"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { Icon } from "./icon";
import { APP_NAME } from "@/lib/constants";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type NavigatorWithStandalone = Navigator & {
  standalone?: boolean;
};

type InstalledRelatedApp = {
  platform?: string;
  id?: string;
  url?: string;
};

type NavigatorWithInstalledRelatedApps = Navigator & {
  getInstalledRelatedApps?: () => Promise<InstalledRelatedApp[]>;
};

function SafariGuideIcon() {
  return (
    <svg className="pwa-ios-guide-icon safari" viewBox="0 0 5120 5120" aria-hidden="true">
      <defs>
        <linearGradient id="pwa-safari-gradient" x2="0" y2="100%">
          <stop offset="0" stopColor="#19d7ff" />
          <stop offset="1" stopColor="#1e64f0" />
        </linearGradient>
      </defs>
      <g fill="#fff">
        <rect width="5120" height="5120" rx="1050" />
        <circle cx="2560" cy="2560" r="2240" fill="url(#pwa-safari-gradient)" />
        <path fill="red" d="M4090 1020 2370 2370l400 400z" />
        <path d="m1020 4090 1350-1720 400 400z" />
      </g>
      <path
        stroke="#fff"
        strokeWidth="30"
        d="M2560 540v330m0 3370v330m350-4000-57 325m-586 3318-57 327M3250 662l-113 310M1984 4138l-113 310m339-3878 57 325m586 3318 57 327M1870 662l113 310m1152 3166 113 310M1552 810l166 286m1685 2918 165 286M1265 1010l212 253m2166 2582 212 253M1015 1258l253 212m2582 2168 253 212M813 1548l286 165m2920 1685 286 165M665 1866l310 113m3166 1150 310 113M574 2202l326 58m3320 588 325 57M545 2555h330m3370 0h330M575 2905l325-57m3320-586 325-57M668 3245l310-113m3165-1152 310-113M815 3563l286-165m2920-1685 286-165M1016 3850l253-212m2580-2166 253-212M1262 4100l212-253m2166-2582 212-253M1552 4300l166-286m1685-2918 165-286M2384 548l16 180m320 3656 16 180M2038 610l47 174m950 3544 47 174M1708 730l76 163m1550 3326 77 163M1404 904l103 148m2106 3006 103 148M1135 1130l127 127m2596 2596 127 127M910 1400l148 103m3006 2107 146 100M734 1703l163 76m3326 1550 163 77M614 2033l174 47m3544 950 174 47M553 2380l180 16m3656 320 180 16m-4014 0 180-16m3656-320 180-16M614 3077l174-47m3544-950 174-47M734 3407l163-76m3326-1550 163-76M910 3710l148-103m3006-2107 146-100M1404 4206l103-148m2105-3006 104-148M1708 4380l77-163M3335 890l77-163M2038 4500l47-174m950-3544 47-174m-698 3952 16-180m320-3656 16-180"
      />
    </svg>
  );
}

function ShareGuideIcon() {
  return (
    <svg className="pwa-ios-guide-icon" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 19V4m0 0-5 5m5-5 5 5" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 11H8.8A2.8 2.8 0 0 0 6 13.8v10.4A2.8 2.8 0 0 0 8.8 27h14.4a2.8 2.8 0 0 0 2.8-2.8V13.8a2.8 2.8 0 0 0-2.8-2.8H21" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
    </svg>
  );
}

function AddHomeGuideIcon() {
  return (
    <svg className="pwa-ios-guide-icon neutral" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="5.5" y="5.5" width="21" height="21" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M16 10.5v11M10.5 16h11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches
    || Boolean((navigator as NavigatorWithStandalone).standalone);
}

function isIosDevice() {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

type Panel = "hidden" | "auto" | "manual" | "choices";
type Device = "ios" | "android" | "installed";
const TEN_MINUTES = 10 * 60 * 1000;
const fallback = new Map<string, string>();

function suppressed(key: string) {
  let value = fallback.get(key);
  try { value ??= localStorage.getItem(key) ?? undefined; } catch { /* Storage is blocked. */ }
  return value === "never" || Number(value) > Date.now();
}

function openInstalledApp() {
  // Chrome requires a user gesture. Keep the URL inside this app's HTTPS scope.
  const { host, pathname, search, href, hash } = window.location;
  const fragment = hash.replaceAll("#", "%23").replaceAll(";", "%3B");
  window.location.assign(`intent://${host}${pathname}${search}${fragment}#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(href)};end`);
}

export function PwaInstallPrompt({ userId, closeSidebar }: { userId: string; closeSidebar: () => void }) {
  const key = "fcfund:pwa-install:v1:" + userId;
  const deferredPrompt = useRef<InstallPromptEvent | null>(null);
  const [device, setDevice] = useState<Device | null>(null);
  const [panel, setPanel] = useState<Panel>("hidden");
  const [canPrompt, setCanPrompt] = useState(false);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const ios = isIosDevice();
    if (isStandalone() || /Zalo/i.test(navigator.userAgent) || (!ios && !/Android/i.test(navigator.userAgent))) return;
    let cancelled = false;
    let installed = false;
    const standalone = window.matchMedia("(display-mode: standalone)");
    function capture(event: Event) {
      event.preventDefault();
      if (installed) return;
      // A late event must never reopen a dismissed guide.
      deferredPrompt.current = event as InstallPromptEvent;
      setCanPrompt(true);
    }
    function finish() {
      installed = true;
      deferredPrompt.current = null;
      setCanPrompt(false);
      setPanel("hidden");
      setDevice(isStandalone() || ios ? null : "installed");
    }
    async function detect() {
      const nav = navigator as NavigatorWithInstalledRelatedApps;
      if (!ios && nav.getInstalledRelatedApps) {
        try {
          const apps = await nav.getInstalledRelatedApps();
          if (cancelled || installed) return;
          if (apps.some(app => app.platform === "webapp")) return finish();
        } catch { /* Manual installation is still available. */ }
      }
      if (!cancelled && !installed) setDevice(ios ? "ios" : "android");
    }
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", finish);
    standalone.addEventListener("change", finish);
    void detect();
    return () => {
      cancelled = true;
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", finish);
      standalone.removeEventListener("change", finish);
    };
  }, []);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== key && event.key !== null) return;
      fallback.delete(key);
      if (suppressed(key)) setPanel(current => current === "manual" ? current : "hidden");
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);

  useEffect(() => {
    if (!device || device === "installed") return;
    let timer: number;
    function check() {
      if (document.hidden || isStandalone() || suppressed(key)) return;
      if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"], .disclosure[open], .sidebar.open, form:focus-within')) return;
      if (document.activeElement?.matches("input, textarea, select, [contenteditable=true]")) return;
      setPanel(current => current === "hidden" ? "auto" : current);
    }
    function schedule(event?: Event) {
      if (event?.target instanceof Element && event.target.closest("form, input, textarea, select, dialog, .sidebar, [contenteditable=true]")) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(check, 300);
    }
    schedule();
    document.addEventListener("click", schedule);
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("pageshow", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("click", schedule);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("pageshow", schedule);
    };
  }, [device, key, pathname]);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (!node.open) node.showModal();
    node.querySelector("button")?.focus({ preventScroll: true });
  }, [panel]);

  function remember(permanent: boolean) {
    const value = permanent ? "never" : String(Date.now() + TEN_MINUTES);
    try {
      localStorage.setItem(key, value);
      fallback.delete(key);
    } catch { fallback.set(key, value); }
    setPanel("hidden");
  }

  async function installAndroid() {
    const prompt = deferredPrompt.current;
    if (!prompt || busy) return;
    deferredPrompt.current = null;
    setCanPrompt(false);
    setBusy(true);
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === "accepted") {
        setDevice(isStandalone() ? null : "installed");
        setPanel("hidden");
      } else {
        setPanel(current => current === "auto" ? "choices" : current);
      }
    } catch { /* Keep the manual guide when Chrome cannot start installation. */ }
    finally { setBusy(false); }
  }

  function dismiss() {
    if (busy) return;
    setPanel(current => current === "manual" ? "hidden" : current === "choices" ? "auto" : "choices");
  }

  if (!device) return null;
  const label = device === "installed" ? "Mở trong ứng dụng" : "Cài đặt ứng dụng";
  return <>
    <button className="sidebar-install" type="button" aria-label={label} title={label} onClick={() => {
      closeSidebar();
      if (device === "installed") openInstalledApp();
      else setPanel("manual");
    }}><Icon name={device === "installed" ? "open-app" : "download"} /></button>
    {panel !== "hidden" && createPortal(
      <dialog ref={dialog} className="pwa-install-gate" aria-label={panel === "choices" ? "Tắt gợi ý cài đặt?" : "Cài đặt " + APP_NAME}
        onCancel={event => { event.preventDefault(); dismiss(); }}>
        <section className="pwa-install-gate-card">
          {panel === "choices" ? <div className="install-choices">
            <h2>Tắt gợi ý cài đặt?</h2>
            <p>Bạn có thể mở lại hướng dẫn bằng nút tải xuống cạnh nút đăng xuất trong menu.</p>
            <button type="button" onClick={() => remember(false)}><Icon name="stopwatch" />
              <span>Tắt tạm thời<small>Hỏi lại sau 10 phút</small></span></button>
            <button type="button" onClick={() => remember(true)}><Icon name="ban" />
              <span>Tắt vĩnh viễn<small>Không bao giờ hỏi lại trên trình duyệt này</small></span></button>
            <button type="button" className="button ghost" onClick={dismiss}>Quay lại</button>
          </div> : <>
            <button className="pwa-install-close" type="button" onClick={dismiss} disabled={busy} aria-label="Đóng thông báo cài ứng dụng">×</button>
            <div className="pwa-install-brand">
              <img src="/icon-192.png" alt="" width="64" height="64" />
              <div>
                <span className="eyebrow">Gợi ý cài đặt</span>
                <strong>Cài {APP_NAME} trên điện thoại</strong>
                <p>Mở nhanh từ màn hình chính và sử dụng toàn màn hình.</p>
              </div>
            </div>
            {device === "android" ? (
              busy ? <p role="status">Đang chờ xác nhận…</p> : canPrompt ?
                <button className="button primary wide" type="button" onClick={installAndroid}>Cài ứng dụng</button> :
                <div className="pwa-install-manual">
                  <strong>Cài bằng menu trình duyệt</strong>
                  <p>Nhấn <b>⋮</b> → <b>Cài đặt ứng dụng</b> hoặc <b>Thêm vào màn hình chính</b>.</p>
                </div>
            ) : (
              <div className="pwa-install-ios-help">
                <strong>Thêm {APP_NAME} vào Màn hình chính</strong>
                <ol>
                  <li>Mở trang này bằng <b>Safari</b>. <SafariGuideIcon /></li>
                  <li>Nhấn <b>Chia sẻ</b> <ShareGuideIcon /> trong thanh công cụ hoặc menu.</li>
                  <li>Chọn <b>Thêm vào Màn hình chính</b>. <AddHomeGuideIcon /></li>
                  <li>Bật <b>Mở dưới dạng ứng dụng web</b> nếu có, rồi nhấn <b>Thêm</b>.</li>
                </ol>
              </div>
            )}
            <small className="pwa-install-note">Sau khi cài, hãy mở {APP_NAME} từ biểu tượng trên màn hình chính.</small>
          </>}
        </section>
      </dialog>, document.body)}
  </>;
}
