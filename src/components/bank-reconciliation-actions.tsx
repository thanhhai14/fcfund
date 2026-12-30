"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { cancelBankReconciliation, confirmBankReconciliation, linkBankPayment } from "@/app/(app)/transactions/reconciliation/actions";
import { formatDate, formatMoney } from "@/lib/format";
import { MutationForm, SubmitButton } from "./mutation-form";
import { SearchableMemberSelect, type MemberSelectOption } from "./searchable-member-select";

export function BankReconciliationActions({ id, initialMember, candidates, memberOptions, amount, date }: {
  initialMember: string; candidates: { id: string; memberId: string | null; date: string; note: string | null }[];
  id: string; amount: number | null; date: string | null; memberOptions: MemberSelectOption[] }) {
  const [showCancellation, setShowCancellation] = useState(false);

  const [selected, selectMember] = useState(initialMember);
  const [choice, setChoice] = useState("");
  const matches = candidates.filter(c => c.memberId === selected).sort((a,b) => Number(b.date === date) - Number(a.date === date));
  const target = matches.find(c => c.id === choice);
  const payment = amount && date ? `${formatMoney(amount)} · ${formatDate(date)}` : null;
  return <>
    <MutationForm action={target ? linkBankPayment : confirmBankReconciliation} className="reconciliation-form"
      confirmLabel={target ? "Liên kết" : "Ghi nhận vào quỹ"} confirmMessage={data => {
        const member = memberOptions.find(option => option.id === data.get("memberId"));
        if (target) return `Liên kết khoản nộp của ${member?.name} với giao dịch nhập tay ngày ${formatDate(target.date)} (#${target.id.slice(0,8)})?\n${payment}\nKhông cộng tiền hoặc gửi lại thông báo.`;
        return `Ghi nhận tiền nộp của ${member?.name}${member?.code ? " (" + member.code + ")" : ""}?\n${payment}\nKhoản này sẽ được cộng vào sổ quỹ.`;
      }}>
      <input type="hidden" name="id" value={id} />
      <SearchableMemberSelect name="memberId" options={memberOptions} required defaultValue={initialMember}
        onSelectionChange={value => { selectMember(value); setChoice(""); }} />
      {matches.length > 0 && <label>Khoản nhập tay cùng số tiền
        <select name="transactionId" required value={choice} onChange={e => setChoice(e.target.value)}>
          <option value="">Chọn khoản để liên kết hoặc ghi mới</option>
          {matches.map(item => <option key={item.id} value={item.id}>
            {item.date === date ? "Cùng ngày · " : ""}{formatDate(item.date)} · {item.note?.slice(0,50) || "Nộp tiền"} · #{item.id.slice(0,8)}
          </option>)}
          <option value="new">Đây là khoản nộp mới</option>
        </select>
        {target && <small>Giữ nguồn Nhập tay. Không cộng thêm tiền.</small>}
      </label>}
      <div className="reconciliation-actions">
        <SubmitButton disabled={!payment || (!!matches.length && !target && choice !== "new")}>{target ? "Liên kết" : "Ghi nhận vào quỹ"}</SubmitButton>
        <button type="button" className="button danger" aria-haspopup="dialog" onClick={() => setShowCancellation(true)}>
          Không thuộc quỹ
        </button>
      </div>
    </MutationForm>
    {showCancellation && <CancellationDialog id={id} payment={payment} onClose={() => setShowCancellation(false)} />}
  </>;
}

function CancellationDialog({ id, payment, onClose }: { id: string; payment: string | null; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [reason, setReason] = useState("");
  const [result, action, pending] = useActionState(
    (_previous: Awaited<ReturnType<typeof cancelBankReconciliation>> | null, data: FormData) => cancelBankReconciliation(data),
    null,
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      reasonRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    if (result?.ok) dialogRef.current?.close();
  }, [result]);

  return <dialog ref={dialogRef} className="acb-cancel-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
    onClose={onClose} onCancel={(event) => { if (pending) event.preventDefault(); }}>
    <form action={action} className="reconciliation-form">
      <h2 id={titleId}>Không thuộc quỹ</h2>
      {payment && <strong>{payment}</strong>}
      <p id={descriptionId}>Khoản này sẽ rời danh sách chờ. Sổ quỹ không thay đổi.</p>
      <input type="hidden" name="id" value={id} />
      <label>Lý do loại bỏ<textarea ref={reasonRef} name="reason" rows={3} maxLength={500} required
        placeholder="Ví dụ: Tiền chuyển cá nhân" value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      {result && !result.ok && <p className="form-message error" role="alert">{result.message}</p>}
      <div className="reconciliation-actions">
        <SubmitButton variant="danger" disabled={!reason.trim()} pendingLabel="Đang loại bỏ…">Xác nhận loại bỏ</SubmitButton>
        <button type="button" className="button secondary" disabled={pending} onClick={() => dialogRef.current?.close()}>Quay lại</button>
      </div>
    </form>
  </dialog>;
}
