"use client";

import { useState } from "react";
import { createFundTransactionAction } from "@/app/(app)/mutations";
import { formatMoney } from "@/lib/format";
import { MoneyInput } from "./money-input";
import { MutationForm, SubmitButton } from "./mutation-form";
import { SearchableMemberSelect, type MemberSelectOption } from "./searchable-member-select";

export function NewTransactionForm({ canPay, canManage, members, categories, matches, balance, today }: {
  canPay: boolean; canManage: boolean; members: MemberSelectOption[];
  categories: { id: string; direction: string; name: string }[];
  matches: { id: string; label: string }[]; balance: number | null; today: string;
}) {
  const [kind, setKind] = useState(canPay ? "MEMBER_PAYMENT" : "OTHER_INCOME");
  const [choice, setChoice] = useState("");
  const [amount, setAmount] = useState<number | null>(null);
  const adjustment = kind === "ADJUSTMENT";
  const direction = adjustment ? choice : kind === "EXPENSE" ? "OUT" : "IN";
  const verb = direction === "OUT" ? "giảm quỹ" : "tăng quỹ";

  return <MutationForm action={async data => {
    const result = await createFundTransactionAction(data);
    setAmount(null);
    if (result.ok) {
      setKind(canPay ? "MEMBER_PAYMENT" : "OTHER_INCOME");
      setChoice("");
    }
    return result;
  }} className="form-grid" closeDisclosureOnSuccess
    confirmLabel={direction === "OUT" ? "Giảm quỹ" : "Tăng quỹ"}
    confirmMessage={adjustment && direction && amount ? `Xác nhận ${verb} ${formatMoney(amount)}?` : undefined}>
    <label>Loại giao dịch<select name="kind" required value={kind} onChange={e => { setKind(e.target.value); setChoice(""); }}>
      {canPay && <option value="MEMBER_PAYMENT">Thành viên nộp tiền</option>}
      {canManage && <>
        <option value="OTHER_INCOME">Thu khác</option>
        <option value="EXPENSE">Khoản chi</option>
        <option value="ADJUSTMENT">Điều chỉnh quỹ</option>
      </>}
    </select></label>
    {adjustment ? <label>Hình thức điều chỉnh<select name="direction" required value={choice} onChange={e => setChoice(e.target.value)}>
      <option value="">Chọn tăng hoặc giảm quỹ</option>
      <option value="IN">+ Tăng quỹ</option><option value="OUT">− Giảm quỹ</option>
    </select></label> : <SearchableMemberSelect key={kind} name="memberId" options={members}
      required={kind === "MEMBER_PAYMENT"} emptyLabel={kind === "MEMBER_PAYMENT" ? undefined : "Không gắn thành viên"} />}
    <label>Danh mục<select key={direction} name="categoryId" disabled={!direction}>
      <option value="">Không chọn</option>
      {categories.filter(c => c.direction === direction).map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
    </select></label>
    <label>Số tiền<MoneyInput name="amount" onAmountChange={setAmount} /></label>
    <label>Ngày giao dịch<input name="transactionDate" type="date" defaultValue={today} required /></label>
    {!adjustment && <label>Gắn với trận<select name="matchId"><option value="">Không gắn trận</option>
      {matches.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>}
    {adjustment && balance !== null && <div className="full panel-note" aria-live="polite">
      Số dư khi tải trang: {formatMoney(balance)}
      {direction && amount !== null && <> · Dự kiến sau điều chỉnh: <strong>{formatMoney(balance + (direction === "OUT" ? -amount : amount))}</strong></>}
    </div>}
    <label className="full">{adjustment ? "Lý do điều chỉnh (bắt buộc)" : "Ghi chú"}
      <textarea key={kind} onChange={e => e.currentTarget.setCustomValidity(adjustment && !e.target.value.trim() ? "Nhập lý do điều chỉnh." : "")} name="note" required={adjustment} placeholder={adjustment ? "Nhập lý do" : "Nội dung thu/chi"} />
    </label>
    <div className="form-actions full"><SubmitButton disabled={adjustment && (!direction || !amount)}>
      {adjustment && direction ? `Xác nhận ${verb}` : "Lưu giao dịch"}
    </SubmitButton></div>
  </MutationForm>;
}
