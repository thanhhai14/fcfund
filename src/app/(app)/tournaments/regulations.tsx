"use client";

import { MutationForm, SubmitButton } from "@/components/mutation-form";
import { PositiveVndInput } from "@/components/positive-vnd-input";
import { formatMoney } from "@/lib/format";
import { MAX_TOURNAMENT_FINE } from "@/lib/positive-vnd";
import { MAX_REGULATIONS_LENGTH } from "@/lib/tournament-regulations";
import type { Tournament } from "@/lib/tournament";
import type { Save } from "./score";

export function TournamentRegulations({ t, manage, action, revision }: {
  t: Tournament; manage: boolean; action: Save; revision: number;
}) {
  const r = t.rules;
  return (
    <section className="cup-stack" aria-label="Điều lệ giải">
      <article className="cup-tile cup-stack">
        <h2>Nội dung điều lệ</h2>
        {t.regulationsHtml
          ? <div className="cup-regulations-document" dangerouslySetInnerHTML={{ __html: t.regulationsHtml }} />
          : <p>Chưa có nội dung điều lệ.</p>}
        {manage && <details>
          <summary>Chỉnh sửa nội dung điều lệ</summary>
          <MutationForm action={action} className="cup-stack" closeDisclosureOnSuccess>
            <input type="hidden" name="op" value="regulations" />
            <label>
              Nội dung điều lệ (văn bản hoặc HTML)
              <textarea
                key={t.regulationsHtml}
                name="regulationsHtml"
                rows={12}
                maxLength={MAX_REGULATIONS_LENGTH}
                defaultValue={t.regulationsHtml ?? ""}
                aria-describedby="cup-regulations-hint"
              />
            </label>
            <small id="cup-regulations-hint">Bạn có thể nhập văn bản thường hoặc dán HTML có tiêu đề, danh sách, liên kết và bảng.</small>
            <SubmitButton>Lưu nội dung điều lệ</SubmitButton>
          </MutationForm>
        </details>}
      </article>
      <article className="cup-tile cup-stack">
        <h2>Cấu hình thi đấu</h2>
        <p>Sân {r.size} · {r.count} đội. Tối thiểu {r.minimum} người khi thi đấu. GK thay thế phải thuộc cùng đội.</p>
        <p>
          Thẻ vàng: {formatMoney(r.yellow)} · Thẻ đỏ: {formatMoney(r.red)}. Hai vàng trong cùng trận chỉ tính
          tiền một đỏ. Một vàng và đỏ trực tiếp tính cả hai.
        </p>
        {manage && <MutationForm action={action} className="cup-stack">
          <input type="hidden" name="op" value="fees" />
          <div className="cup-pair" key={revision}>
            <label>Phạt thẻ vàng (₫)<PositiveVndInput name="yellow" max={MAX_TOURNAMENT_FINE} defaultValue={r.yellow} /></label>
            <label>Phạt thẻ đỏ (₫)<PositiveVndInput name="red" max={MAX_TOURNAMENT_FINE} defaultValue={r.red} /></label>
          </div>
          <small>Mức mới áp dụng cho cả thẻ đã ghi. Không đổi án treo giò, Fair Play hay công nợ chung.</small>
          <SubmitButton>Lưu mức phạt</SubmitButton>
        </MutationForm>}
        <p>Hai vàng cùng trận hoặc đỏ trực tiếp: nghỉ trận kế tiếp của đội. Không cộng dồn thẻ vàng giữa các trận.</p>
        {r.format !== "league" && (
          <p>Hòa ở vòng loại trực tiếp: đá luân lưu. {r.third && r.count >= 4 ? "Có trận tranh hạng ba." : "Không tranh hạng ba."}</p>
        )}
      </article>
    </section>
  );
}
