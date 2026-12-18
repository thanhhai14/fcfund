"use client";

import { useRef, useState } from "react";
import { drivePreviewUrl } from "@/lib/tournament-regulations";

export function CupDocument({ id }: { id?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [version, setVersion] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const url = drivePreviewUrl(id);
  if (!url) return <p>Liên kết điều lệ không hợp lệ.</p>;
  const frame = <iframe key={version} src={url} title="Điều lệ giải đấu trên Google Drive"
    referrerPolicy="no-referrer" allowFullScreen />;
  return <div className="cup-document">
    <div className="cup-document-actions">
      <button className="button secondary" type="button" onClick={() => setVersion(v => v + 1)}>Tải lại</button>
      <button className="button secondary" type="button" onClick={() => {
        dialog.current?.showModal();
        setExpanded(true);
      }}>Toàn màn hình</button>
      <a className="button secondary" href={url} target="_blank" rel="noreferrer">Mở tài liệu ↗</a>
    </div>
    {!expanded && frame}
    <dialog ref={dialog} aria-label="Điều lệ toàn màn hình" onClose={() => setExpanded(false)}>
      <button type="button" className="button secondary" onClick={() => dialog.current?.close()}>Đóng</button>
      {expanded && frame}
    </dialog>
    <small>Nếu không thấy tài liệu, hãy chọn “Mở tài liệu” để kiểm tra quyền xem trên Google Drive.</small>
  </div>;
}
