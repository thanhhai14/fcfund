"use client";
/* eslint-disable @next/next/no-img-element */

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SheetZoom } from "./sheet-zoom";
import { copyList, sheetParts } from "./sheet-source";
import { Icon } from "./icon";

const REPORT_TIMEZONE = "Asia/Ho_Chi_Minh";

function needsSafariWarmup() {
  const userAgent = window.navigator.userAgent;
  return /AppleWebKit/i.test(userAgent) && !/(CriOS|FxiOS|EdgiOS|OPiOS|Chrome|Chromium|Android)/i.test(userAgent);
}

function capturedAtLabel() {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: REPORT_TIMEZONE,
  }).format(new Date());
}

async function waitForImages(node: HTMLElement) {
  await Promise.all(Array.from(node.querySelectorAll("img")).map(async (image) => {
    if (!image.complete) {
      await new Promise<void>((resolve) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => resolve(), { once: true });
        window.setTimeout(resolve, 8000);
      });
    }
    if (image.naturalWidth > 0 && typeof image.decode === "function") {
      await Promise.race([
        image.decode().catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 3000)),
      ]);
    }
  }));
}

async function blobToThumbnailDataUrl(blob: Blob) {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.decoding = "sync";
    image.src = objectUrl;
    await new Promise<void>((resolve, reject) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => reject(new Error("Không giải mã được ảnh.")), { once: true });
    });
    if (typeof image.decode === "function") await image.decode().catch(() => undefined);
    const maxDimension = 128;
    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Không tạo được thumbnail avatar.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function runWithConcurrency<T>(items: T[], limit: number, worker: (item: T) => Promise<void>) {
  let nextIndex = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const item = items[nextIndex];
      nextIndex += 1;
      await worker(item);
    }
  }));
}

async function inlineImages(node: HTMLElement) {
  const images = Array.from(node.querySelectorAll("img"));
  const imagesBySource = new Map<string, HTMLImageElement[]>();

  images.forEach((image) => {
    image.loading = "eager";
    const source = image.currentSrc || image.src;
    if (!source || source.startsWith("data:") || source.startsWith("blob:")) return;
    imagesBySource.set(source, [...(imagesBySource.get(source) ?? []), image]);
  });

  let failedImages = 0;
  await runWithConcurrency(Array.from(imagesBySource.entries()), 3, async ([source, sourceImages]) => {
    try {
      const response = await fetch(source, { credentials: "include", cache: "default" });
      if (!response.ok) throw new Error(`Không tải được ảnh (${response.status}).`);
      const dataUrl = await blobToThumbnailDataUrl(await response.blob());
      sourceImages.forEach((image) => {
        image.removeAttribute("srcset");
        image.src = dataUrl;
      });
    } catch {
      failedImages += sourceImages.length;
      sourceImages.forEach(image => {
        image.replaceWith((image.alt || "FC").replace(/^Avatar /, "").trim().split(/\s+/).slice(-2).map(word => word[0]).join("").toUpperCase());
      });
    }
  });

  await waitForImages(node);
  await new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
  return failedImages;
}

type Props = {
  cupPhoto?: boolean;
  title: string;
  subtitle?: string;
  clubName?: string;
  logoUrl?: string | null;
  filename?: string;
  width?: number;
  children?: React.ReactNode;
  source?: "table" | "teams" | "awards";
  sourceId?: string;
  awardChoices?: { id: string; label: string }[];
  disabled?: boolean;
};

async function exportPart(sheet: HTMLElement, part: number, filename: string) {
  const parts = sheetParts(sheet);
  const [start, end] = parts[part];
  const node = sheet.cloneNode(true) as HTMLElement;
  if (parts.length > 1) {
    node.querySelectorAll("tbody > tr").forEach((r, i) => { if (i < start || i >= end) r.remove(); });
    if (part !== parts.length - 1) node.querySelectorAll("tfoot").forEach(f => f.remove());
    node.querySelector(".report-export-title p")?.append(` · Phần ${part+1}/${parts.length} · Dòng ${start+1}–${end}`);
    filename = filename.replace(/\.png$/, `-phan-${part+1}.png`);
  }
  const host = document.createElement("div");
  host.className = "report-export-source";
  host.setAttribute("aria-hidden", "true");
  host.append(node);
  document.body.append(host);
  try {
    await document.fonts.ready;
    const failed = await inlineImages(node);
    const { toBlob } = await import("html-to-image");
    const width = node.scrollWidth, height = node.scrollHeight;
    const pixelRatio = Math.min(2, 8000 / Math.max(width,height), Math.sqrt(12_000_000 / (width*height)));
    if (pixelRatio < .5) throw new Error("Bảng quá lớn, hãy lọc bớt dữ liệu.");
    const options = { width, height, pixelRatio, backgroundColor: "#f7f4f5", cacheBust: true,
      includeQueryParams: true, fetchRequestInit: { credentials: "include" } } as const;
    if (needsSafariWarmup()) {
      await toBlob(node, options);
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    const blob = await toBlob(node, options);
    if (!blob) throw new Error("Không tạo được ảnh.");
    return { file: new File([blob], filename, { type: "image/png" }), failed };
  } finally { host.remove(); }
}

function download(file: File) {
  const link = document.createElement("a");
  link.download = file.name;
  link.href = URL.createObjectURL(file);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

type View = { content: React.ReactNode; copy?: HTMLElement; club: string; logo?: string | null; time: string; context: string };

function Viewer({ view, close, title, subtitle, width = 1060, filename = title + ".png" }: Props & { view: View; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const copied = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState<File | null>(null);
  const [part, setPart] = useState(0);
  const [pages, setPages] = useState(1);

  useLayoutEffect(() => {
    const modal = dialog.current!;
    if (view.copy) copied.current!.replaceChildren(view.copy);
    modal.showModal();
    const node = sheet.current!;
    const observer = new ResizeObserver(() => {
      const count = sheetParts(node).length;
      setPages(count);
      setPart(n => Math.min(n, count-1));
    });
    observer.observe(node);
    return () => { observer.disconnect(); modal.close(); };
  }, [view]);

  async function save(share: boolean) {
    if (busy || !sheet.current) return;
    setBusy(true);
    setMessage("");
    try {
      let file = ready;
      if (!file) {
        const result = await exportPart(sheet.current, part, filename);
        if (!sheet.current) return;
        file = result.file;
        setReady(file);
        if (result.failed) {
          setMessage(`${result.failed} ảnh không tải được, đã thay bằng chữ viết tắt. Bấm lại để tiếp tục.`);
          return;
        }
      }
      if (share && navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        if (navigator.userActivation && !navigator.userActivation.isActive) {
          setMessage("Ảnh đã sẵn sàng. Nhấn Chia sẻ lần nữa để gửi.");
          return;
        }
        await navigator.share({ files: [file], title });
      } else {
        download(file);
        if (share) setMessage("Thiết bị không hỗ trợ chia sẻ tệp. Đã chuyển sang tải PNG.");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setMessage("Không thể hoàn tất. Hãy thử tải PNG hoặc lọc bớt dữ liệu.");
    } finally { setBusy(false); }
  }

  return <dialog ref={dialog} className="sheet-viewer" aria-label={title}
    onCancel={e => { e.preventDefault(); close(); }} onKeyDown={e => e.stopPropagation()}>
    <header><strong>{title}</strong><button type="button" aria-label="Đóng" onClick={close}>×</button></header>
    <SheetZoom>
      <div className="report-export-sheet" ref={sheet} style={{ width }}>
        <header className="report-export-header">
          <div className="report-export-brand">
            {view.logo ? <img src={view.logo} alt={view.club} width="72" height="72" /> : <span>{view.club.slice(0, 2).toUpperCase()}</span>}
            <div><small>FCFUND</small><strong>{view.club}</strong></div>
          </div>
          <div className="report-export-title"><h1>{title}</h1><p>{[view.context,subtitle].filter(Boolean).join(" · ")}</p></div>
          <div className="report-export-time"><small>NGÀY CHỤP</small><span>{view.time}</span><b>Asia/Ho_Chi_Minh</b></div>
        </header>
        {view.copy ? <div ref={copied} className="sheet-copy" /> : view.content}
        <footer className="report-export-footer"><span>{view.club}</span><span>FCFund · Dữ liệu tại thời điểm mở</span></footer>
      </div>
    </SheetZoom>
    <footer>
      {message && <small role="status">{message}</small>}
      {pages > 1 && <select aria-label="Phần ảnh cần xuất" disabled={busy} value={part}
        onChange={e => { setPart(Number(e.target.value)); setReady(null); setMessage(""); }}>
        {Array.from({length: pages}, (_,i) => <option key={i} value={i}>Phần {i+1}/{pages}</option>)}
      </select>}
      <button type="button" className="button secondary" disabled={busy} onClick={() => save(false)}>{busy ? "Đang tạo…" : "Tải PNG"}</button>
      <button type="button" className="button primary" disabled={busy} onClick={() => save(true)}>Chia sẻ</button>
    </footer>
  </dialog>;
}

export function ReportImageExporter(props: Props) {
  const [view, setView] = useState<View | null>(null);
  function open(button: HTMLElement, sourceId = props.sourceId) {
    const brand = document.querySelector<HTMLImageElement>(".sidebar-brand img, .public-club img");
    const club = props.clubName ?? document.querySelector(".sidebar-brand strong, .public-club")?.textContent?.trim() ?? "FCFund";
    const logo = props.logoUrl === undefined ? brand?.src : props.logoUrl;
    const container = button.closest(".collection-toolbar-shell") ?? button;
    let source: HTMLElement | null = null;
    if (props.source) {
      let next: Element | null = sourceId ? document.getElementById(sourceId) : container.nextElementSibling;
      while (next?.matches('input[type="hidden"]')) next = next.nextElementSibling;
      const selector = props.source === "awards" ? ".award-grid,.award-card" : ".cup-grid,.team-columns,.match-team-view-grid";
      source = props.source === "table" ? next?.querySelector("table") ?? null :
        next?.matches(selector) ? next as HTMLElement : null;
      if (!source) {
        window.alert("Không tìm thấy danh sách. Vui lòng mở lại bảng.");
        return;
      }
    }
    const context = document.querySelector(".cup-hero h1, .page-header h1")?.textContent ?? "";
    setView({ content: props.children, copy: source ? copyList(source) : undefined,
      club, logo, time: capturedAtLabel(), context: props.clubName || context === props.title ? "" : context });
  }
  return <>
    {props.awardChoices ? <label className="button secondary small report-export-icon-button award-camera" title="Chụp bảng vinh danh">
      <Icon name="camera" />
      <select aria-label="Chụp bảng vinh danh" value="" disabled={props.disabled}
        onChange={event => open(event.currentTarget, event.target.value)}>
        <option disabled value="">Chọn bảng cần chụp</option>
        <option value={props.sourceId}>Toàn bộ bảng vinh danh</option>
        {props.awardChoices.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
    </label> :
    <button hidden={props.cupPhoto} data-cup-photo={props.cupPhoto ? props.title : undefined} className="button secondary small report-export-icon-button list-camera" type="button" disabled={props.disabled}
      aria-label="Xem danh sách dạng ảnh" title="Xem danh sách dạng ảnh" onClick={e => open(e.currentTarget)}><Icon name="camera" /></button>}
    {view && createPortal(<Viewer {...props} view={view} close={() => setView(null)} />, document.body)}
  </>;
}
