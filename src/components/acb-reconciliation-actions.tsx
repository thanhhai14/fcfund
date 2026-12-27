"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { cancelAcbReconciliation, confirmAcbReconciliation } from "@/app/(app)/transactions/reconciliation/actions";
import { formatDate, formatMoney } from "@/lib/format";
import { MutationForm, SubmitButton } from "./mutation-form";
import { SearchableMemberSelect, type MemberSelectOption } from "./searchable-member-select";

export function AcbReconciliationActions({ id, memberOptions, amount, date }: { id: string; amount: number | null; date: string | null; memberOptions: MemberSelectOption[] }) {
  const [showCancellation, setShowCancellation] = useState(false);

  const payment = amount && date ? `${formatMoney(amount)} · ${formatDate(date)}` : null;
  return <>
    <MutationForm action={confirmAcbReconciliation} className="reconciliation-form"
      confirmLabel="Ghi nhận vào quỹ" confirmMessage={data => {
        const member = memberOptions.find(option => option.id === data.get("memberId"));
        return `Ghi nhận tiền nộp của ${member?.name}${member?.code ? " (" + member.code + ")" : ""}?\n${payment}\nKhoản này sẽ được cộng vào sổ quỹ.`;
      }}>
      <input type="hidden" name="id" value={id} />
      <SearchableMemberSelect name="memberId" options={memberOptions} required />
      <div className="reconciliation-actions">
        <SubmitButton disabled={!payment}>Ghi nhận vào quỹ</SubmitButton>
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
    (_previous: Awaited<ReturnType<typeof cancelAcbReconciliation>> | null, data: FormData) => cancelAcbReconciliation(data),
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
