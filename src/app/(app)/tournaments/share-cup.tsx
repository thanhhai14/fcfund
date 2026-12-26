"use client";
import { showToast } from "@/components/ui-feedback";

import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { MutationForm } from "@/components/mutation-form";
import { Icon } from "@/components/icon";
import type { Save } from "./score";

export function ShareCup({ action, url }: { action: Save; url: string }) {
  async function share(copy: boolean) {
    try {
      if (!copy && navigator.share) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        showToast("Đã sao chép liên kết.");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) window.prompt("Sao chép liên kết", url);
    }
  }
  return <aside className="panel cup-stack" style={{ marginBottom: 18 }}>
    <div className="cup-line"><h3>Chia sẻ giải đấu</h3><b>{url ? "Đang công khai" : "Đang tắt"}</b></div>
    <MutationForm action={action} className="cup-share-actions">
      <input type="hidden" name="op" value={url ? "unpublish" : "publish"} />
      {url && <>
        <a href={url} target="_blank" rel="noreferrer"><u>{url}</u></a>
        <button type="button" className="button secondary" title="Chia sẻ" aria-label="Chia sẻ" onClick={() => share(false)}><Icon name="share" /></button>
        <button type="button" className="button secondary" title="Sao chép link" aria-label="Sao chép link" onClick={() => share(true)}><Icon name="copy" /></button>
      </>}
      <ConfirmSubmitButton className="button secondary" ariaLabel={url ? "Tắt chia sẻ" : undefined}
        pendingLabel={url ? null : "Đang xử lý…"}
        message={url ? "Tắt chia sẻ? Link cũ sẽ không dùng lại được." : "Công khai giải đấu cho mọi người, kể cả người chưa đăng nhập?"}>
        {url ? <Icon name="ban" /> : "Công khai giải đấu"}
      </ConfirmSubmitButton>
    </MutationForm>
  </aside>;
}
