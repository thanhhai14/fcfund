/* eslint-disable @next/next/no-img-element */
"use client";
import { SettingsGroup } from "@/components/settings-group";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Tournament } from "@/lib/tournament";
import { ClientImageError, optimizeBannerFile } from "@/lib/client-image";
import { MutationForm, SubmitButton } from "./mutation-form";
import { ConfirmSubmitButton } from "./confirm-submit-button";

type Save = (data: FormData) => Promise<{ ok: boolean; message: string }>;

export function BannerForm({ action, children, className }: { action: Save; children: ReactNode; className: string }) {
  async function submit(data: FormData) {
    const file = data.get("banner");
    if (file instanceof File && file.size) {
      try {
        data.set("banner", await optimizeBannerFile(file));
      } catch (e) {
        return { ok: false, message: e instanceof ClientImageError ? e.message : "Không xử lý được banner." };
      }
    }
    return action(data);
  }
  return <MutationForm action={submit} className={className}>{children}</MutationForm>;
}

export function BannerInput({ required = false }: { required?: boolean }) {
  const [preview, setPreview] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const form = input.current?.form;
    const reset = () => setPreview("");
    form?.addEventListener("reset", reset);
    return () => {
      form?.removeEventListener("reset", reset);
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);
  return <div className="cup-stack">
    <label>Banner giải đấu{!required && " (tùy chọn)"}
      <input type="file" ref={input} name="banner" accept="image/jpeg,image/png,image/webp" required={required}
        onChange={e => {
          const file = e.target.files?.[0];
          const invalid = file && (!["image/jpeg","image/png","image/webp"].includes(file.type) || !file.size || file.size > 10 * 1024 * 1024);
          e.target.setCustomValidity(invalid ? "Chọn ảnh JPG, PNG hoặc WebP tối đa 10 MB." : "");
          if (invalid) e.target.reportValidity();
          setPreview(file && !invalid ? URL.createObjectURL(file) : "");
        }} />
    </label>
    <small>JPG, PNG hoặc WebP · Tối đa 10 MB · Khuyến nghị ảnh ngang 2:1. Ảnh sẽ hiển thị nguyên khung khi chia sẻ giải.</small>
    {preview && <img className="cup-banner-preview" src={preview} alt="Xem trước banner đã chọn" />}
  </div>;
}

export function BannerEditor({ action, exists }: { action: Save; exists: boolean }) {
  return <SettingsGroup title="Banner giải đấu" icon="camera"
    description={exists ? "Thay hoặc xóa ảnh đại diện giải đấu" : "Tải ảnh đại diện giải đấu"}>
    <div className="cup-stack">
      <BannerForm action={action} className="cup-stack">
        <input type="hidden" name="op" value="banner" />
        <BannerInput required />
        <SubmitButton>{exists ? "Thay banner" : "Lưu banner"}</SubmitButton>
      </BannerForm>
      {exists && <MutationForm action={action}>
        <input type="hidden" name="op" value="remove-banner" />
        <ConfirmSubmitButton message="Xóa banner khỏi giải và trang công khai?">Xóa banner</ConfirmSubmitButton>
      </MutationForm>}
    </div>
  </SettingsGroup>;
}

export function TournamentHero({ src, banner, title, children, decoration }: {
  src: string; banner: Tournament["banner"]; title: string; children: ReactNode; decoration?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState("");
  const [zoom, setZoom] = useState(false);
  const url = src + "?v=" + banner?.key;
  if (!banner || failed === url) return <header className="cup-hero">{decoration}{children}</header>;
  return <header className="cup-hero cup-hero-banner">
    <button className="cup-banner-open" type="button" aria-label="Phóng to banner" onClick={() => dialog.current?.showModal()}>
      <img src={url} width={banner.width} height={banner.height} alt={"Banner " + title} onError={() => setFailed(url)} />
    </button>
    <div className="cup-banner-info">{children}</div>
    <dialog ref={dialog} className="cup-banner-dialog" aria-label="Banner giải đấu" onClose={() => setZoom(false)}>
      <div>
        <button className="button secondary" type="button" onClick={() => setZoom(!zoom)}>{zoom ? "Thu nhỏ" : "Phóng to"}</button>
        <button className="button secondary" type="button" onClick={() => dialog.current?.close()}>Đóng</button>
      </div>
      <section><img className={zoom ? "zoom" : ""} src={url} alt={"Banner " + title} /></section>
    </dialog>
  </header>;
}

export function BannerThumbnail({ id, banner }: { id: string; banner: NonNullable<Tournament["banner"]> }) {
  return <img className="cup-thumbnail" src={`/api/tournaments/${id}/banner?thumb&v=${banner.key}`}
    alt="" loading="lazy" width={banner.width} height={banner.height} onError={e => { e.currentTarget.hidden = true; }} />;
}
