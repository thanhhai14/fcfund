"use client";

import { useState } from "react";
import { SettingsGroup } from "@/components/settings-group";
import { CupDocument } from "@/components/cup-document";
import { BannerEditor } from "@/components/tournament-banner";
import { MutationForm, SubmitButton } from "@/components/mutation-form";
import { MoneyInput } from "@/components/money-input";
import { formatMoney } from "@/lib/format";
import { MAX_TOURNAMENT_FINE } from "@/lib/positive-vnd";
import { MAX_REGULATIONS_LENGTH, drivePreviewUrl, googleDocumentId } from "@/lib/tournament-regulations";
import type { Tournament } from "@/lib/tournament";
import type { Save } from "./score";

function RegulationsEditor({ t, action }: { t: Tournament; action: Save }) {
  const [source, setSource] = useState<string>(t.regulationsSource ?? "html");
  const [url, setUrl] = useState(drivePreviewUrl(t.regulationsDocumentId));
  const [html, setHtml] = useState(t.regulationsHtml ?? "");
  const [preview, setPreview] = useState(false);
  const id = googleDocumentId(url);
  return <SettingsGroup title="Chỉnh sửa nội dung điều lệ" icon="edit"
    description="Liên kết Google Docs hoặc nhập văn bản, HTML"
    onToggle={event => { if (!event.currentTarget.open) setPreview(false); }}>
    <MutationForm action={action} className="cup-stack" closeDisclosureOnSuccess>
      <input type="hidden" name="op" value="regulations" />
      <label>Nguồn nội dung
        <select name="regulationsSource" value={source} onChange={e => {
          setSource(e.target.value);
          setPreview(false);
        }}>
          <option value="html">Nhập trực tiếp</option>
          <option value="google_docs">Google Docs</option>
        </select>
      </label>
      {source === "google_docs" ? <>
        <label>Liên kết Google Docs hoặc Drive
          <input type="url" name="documentUrl" required maxLength={2048} value={url}
            placeholder="https://docs.google.com/document/d/…/edit"
            onChange={e => { setUrl(e.target.value); setPreview(false); }} />
        </label>
        {url && !id && <p role="alert" className="cup-alert">Dán đường dẫn tài liệu gốc, không dùng link công bố /pub.</p>}
        <small>Để khách xem không cần đăng nhập, chọn “Bất kỳ ai có đường liên kết” → “Người xem” trên Google.
          Kiểm tra bằng cửa sổ ẩn danh. Mọi nội dung trong tài liệu, kể cả Seed và tiền phạt, sẽ hiển thị.
          Tắt chia sẻ giải không thu hồi quyền trên Google.</small>
        <button className="button secondary" type="button" disabled={!id}
          aria-expanded={preview} onClick={() => setPreview(!preview)}>{preview ? "Đóng xem trước" : "Xem trước"}</button>
        {preview && id && <CupDocument id={id} />}
      </> : <>
        <label>Nội dung điều lệ (văn bản hoặc HTML)
          <textarea name="regulationsHtml" rows={12} maxLength={MAX_REGULATIONS_LENGTH}
            value={html} onChange={e => setHtml(e.target.value)} aria-describedby="cup-regulations-hint" />
        </label>
        <small id="cup-regulations-hint">Bạn có thể nhập văn bản thường hoặc dán HTML có tiêu đề, danh sách, liên kết và bảng.</small>
      </>}
      <SubmitButton disabled={source === "google_docs" && !id}>Lưu nội dung điều lệ</SubmitButton>
    </MutationForm>
  </SettingsGroup>;
}

export function TournamentRegulations({ t, manage, action, revision }: {
  t: Tournament; manage: boolean; action: Save; revision: number;
}) {
  const r = t.rules;
  return (
    <section className="cup-stack" aria-label="Điều lệ giải">
      <article className="cup-tile cup-stack">
        <h2>Nội dung điều lệ</h2>
        {t.regulationsSource === "google_docs" ? <CupDocument id={t.regulationsDocumentId} /> : t.regulationsHtml
          ? <div className="cup-regulations-document" dangerouslySetInnerHTML={{ __html: t.regulationsHtml }} />
          : <p>Chưa có nội dung điều lệ.</p>}
      </article>
      {manage && <RegulationsEditor key={revision} t={t} action={action} />}
      {manage && <BannerEditor action={action} exists={!!t.banner} />}
      <SettingsGroup title="Cấu hình thi đấu" icon="settings"
        description={`Sân ${r.size} · ${r.count} đội · Tối thiểu ${r.minimum} người khi thi đấu`}>
        <div className="cup-stack">
          <p>GK thay thế phải thuộc cùng đội.</p>
          <p>Hai vàng cùng trận hoặc đỏ trực tiếp: {r.suspendNext !== false ? "nghỉ trận kế tiếp của đội" : "chỉ rời sân trận đó"}. Không cộng dồn thẻ vàng giữa các trận.</p>
          {manage && <MutationForm action={action} className="cup-stack">
            <input type="hidden" name="op" value="discipline" />
            <label className="check-field" key={revision}><input type="checkbox" name="suspendNext" defaultChecked={r.suspendNext !== false} /> Treo giò trận kế tiếp</label>
            <small>Áp dụng cho trận chưa ghi kết quả, kể cả thẻ đã nhận ở trận liền trước. Không đổi tiền phạt.</small>
            <SubmitButton>Lưu quy định treo giò</SubmitButton>
          </MutationForm>}
          {r.format !== "league" && (
            <p>Hòa ở vòng loại trực tiếp: đá luân lưu. {r.third && r.count >= 4 ? "Có trận tranh hạng ba." : "Không tranh hạng ba."}</p>
          )}
        </div>
      </SettingsGroup>
      <SettingsGroup title="Mức phạt thẻ" icon="coins"
        description={`Thẻ vàng: ${formatMoney(r.yellow)} · Thẻ đỏ: ${formatMoney(r.red)}`}>
        <div className="cup-stack">
          <p>Hai vàng trong cùng trận chỉ tính tiền một đỏ. Một vàng và đỏ trực tiếp tính cả hai.</p>
          {manage && <MutationForm action={action} className="cup-stack">
            <input type="hidden" name="op" value="fees" />
            <div className="cup-pair" key={revision}>
              <label>Phạt thẻ vàng (₫)<MoneyInput name="yellow" max={MAX_TOURNAMENT_FINE} defaultValue={r.yellow} /></label>
              <label>Phạt thẻ đỏ (₫)<MoneyInput name="red" max={MAX_TOURNAMENT_FINE} defaultValue={r.red} /></label>
            </div>
            <small>Mức mới áp dụng cho cả thẻ đã ghi. Không đổi án treo giò, Fair Play hay công nợ chung.</small>
            <SubmitButton>Lưu mức phạt</SubmitButton>
          </MutationForm>}
        </div>
      </SettingsGroup>
    </section>
  );
}
