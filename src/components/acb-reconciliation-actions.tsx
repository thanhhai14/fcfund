"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { cancelAcbReconciliation, confirmAcbReconciliation } from "@/app/(app)/transactions/reconciliation/actions";
import { MutationForm, SubmitButton } from "./mutation-form";
import { SearchableMemberSelect, type MemberSelectOption } from "./searchable-member-select";

export function AcbReconciliationActions({ id, memberOptions }: { id: string; memberOptions: MemberSelectOption[] }) {
  const [showCancellation, setShowCancellation] = useState(false);

  return <>
    <MutationForm action={confirmAcbReconciliation} className="reconciliation-form">
      <input type="hidden" name="id" value={id} />
      <SearchableMemberSelect name="memberId" options={memberOptions} required />
      <div className="reconciliation-actions">
        <SubmitButton>Xác nhận</SubmitButton>
        <button type="button" className="button danger" aria-haspopup="dialog" onClick={() => setShowCancellation(true)}>
          Hủy đối chiếu
        </button>
      </div>
    </MutationForm>
    {showCancellation && <CancellationDialog id={id} onClose={() => setShowCancellation(false)} />}
  </>;
}

function CancellationDialog({ id, onClose }: { id: string; onClose: () => void }) {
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
      <h2 id={titleId}>Hủy đối chiếu</h2>
      <p id={descriptionId}>Khoản này sẽ rời danh sách chờ. Sổ quỹ không thay đổi.</p>
      <input type="hidden" name="id" value={id} />
      <label>Lý do hủy<textarea ref={reasonRef} name="reason" rows={3} maxLength={500} required
        placeholder="Ví dụ: Tiền chuyển cá nhân" value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      {result && !result.ok && <p className="form-message error" role="alert">{result.message}</p>}
      <div className="reconciliation-actions">
        <SubmitButton variant="danger" disabled={!reason.trim()} pendingLabel="Đang hủy…">Xác nhận hủy</SubmitButton>
        <button type="button" className="button secondary" disabled={pending} onClick={() => dialogRef.current?.close()}>Hủy</button>
      </div>
    </form>
  </dialog>;
}
