"use client";

import { useState, useActionState } from "react";
import { operators, type Rules } from "@/lib/banking/rules";
import { saveBankRules, previewBankNotification } from "@/app/(app)/settings/acb-actions";
import { MutationForm, SubmitButton } from "./mutation-form";

export function BankRules({ initial, version }: { initial: Rules; version: string }) {
  const [rules, setRules] = useState(initial);
  const update = (index: number, value: Partial<Rules[number]>) =>
    setRules(rules.map((r, i) => i === index ? { ...r, ...value } : r));
  return <details><summary>Quy tắc loại trừ · {rules.filter(r => r.enabled).length} đang bật</summary>
    <MutationForm className="form-stack" action={saveBankRules} confirmMessage="Áp dụng quy tắc mới cho các khoản nhận tiếp theo? Khoản bị loại sẽ không vào lịch sử hoặc sổ quỹ.">
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="rules" value={JSON.stringify(rules)} />
      <p className="panel-note">So sánh phần sau GD:, không phân biệt hoa thường. Chỉ cần khớp một quy tắc để bỏ qua.</p>
      {rules.map((rule, i) => <div className="panel form-stack" key={i}>
        <label className="check-field"><input type="checkbox" checked={rule.enabled} onChange={e => update(i, { enabled: e.target.checked })} />Bật quy tắc {i + 1}</label>
        <div className="form-row">
          <label>Điều kiện<select value={rule.operator} onChange={e => update(i, { operator: e.target.value as Rules[number]["operator"] })}>
            {Object.entries(operators).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Nội dung<input required maxLength={120} value={rule.text} onChange={e => update(i, { text: e.target.value })} /></label>
        </div>
        <button type="button" className="button secondary small" onClick={() => setRules(rules.filter((_, j) => i !== j))}>Xóa quy tắc</button>
      </div>)}
      <button type="button" className="button secondary" disabled={rules.length >= 20}
        onClick={() => setRules([...rules, { enabled: true, operator: "prefix", text: "" }])}>Thêm quy tắc</button>
      <SubmitButton>Lưu quy tắc</SubmitButton>
    </MutationForm>
  </details>;
}

export function BankPreview({ direct }: { direct: boolean }) {
  const [result, submit, pending] = useActionState(async (_: unknown, form: FormData) => previewBankNotification(form), null);
  return <details><summary>Kiểm tra mẫu {direct ? "JSON" : "thông báo"}</summary>
    <form action={submit} className="form-stack">
      <p className="panel-note">Dùng quy tắc đã lưu. Chỉ kiểm tra nhận diện, không xét mốc bật, không lưu mẫu, không ghi quỹ hay gửi thông báo.</p>
      <label>{direct ? "JSON nhận tiền" : "Thông báo gốc"}<textarea name="notification" required maxLength={4096} rows={5} placeholder={direct ? "Dán JSON…" : "Dán thông báo ACB ONE…"} /></label>
      <button disabled={pending} className="button secondary">Phân tích mẫu</button>
      {result && <p role="status" className={result.ok ? "form-message success" : "form-message error"}>{result.message}</p>}
    </form>
  </details>;
}
