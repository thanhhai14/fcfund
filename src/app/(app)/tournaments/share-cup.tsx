"use client";

import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { MutationForm } from "@/components/mutation-form";
import type { Save } from "./score";

export function ShareCup({ action, url }: { action: Save; url: string }) {
  async function share(copy: boolean) {
    try {
      if (!copy && navigator.share) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        window.alert("Đã sao chép liên kết.");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) window.prompt("Sao chép liên kết", url);
    }
  }
  return <aside className="panel cup-stack" style={{ marginBottom: 18 }}>
    <div className="cup-line"><h3>Chia sẻ giải đấu</h3><b>{url ? "Đang công khai" : "Đang tắt"}</b></div>
    {url && <a href={url} target="_blank" rel="noreferrer"><u>{url}</u></a>}
    <small>Mã ngắn có thể đoán được. Bất kỳ ai cũng có thể xem tên, ảnh, đội hình, lịch, kết quả, thống kê và toàn bộ văn bản điều lệ. Hãy kiểm tra nội dung trước khi chia sẻ.</small>
    <MutationForm action={action} className="cup-line">
      <input type="hidden" name="op" value={url ? "unpublish" : "publish"} />
      {url && <>
        <button type="button" className="button secondary" onClick={() => share(true)}>Sao chép link</button>
        <button type="button" className="button primary" onClick={() => share(false)}>Chia sẻ</button>
      </>}
      <ConfirmSubmitButton className={url ? "button danger" : "button primary"}
        message={url ? "Tắt chia sẻ? Link cũ sẽ không dùng lại được." : "Công khai giải đấu cho mọi người, kể cả người chưa đăng nhập?"}>
        {url ? "Tắt chia sẻ" : "Công khai giải đấu"}
      </ConfirmSubmitButton>
    </MutationForm>
  </aside>;
}
