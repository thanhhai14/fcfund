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
    <small>Mã ngắn có thể đoán được. Trước khi chốt, khách xem tên, ảnh, Tier và GK, không thấy đội hình nháp.
      Sau khi chốt, cùng liên kết sẽ hiện đội hình chính thức, lịch và kết quả. Điều lệ luôn hiển thị khi công khai.</small>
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
