"use client";

import { startTransition, useActionState, useState, type ReactNode } from "react";
import { confirmMatchTeamsAction, saveManualTeamsAction } from "./actions";

export function DraftEditor({ matchId, versionId, isAdmin, children }: {
  matchId: string; versionId: string; isAdmin: boolean; children: ReactNode;
}) {
  const [generation, reset] = useState(0);
  const [changes, setChanges] = useState(0);
  const [result, submit, pending] = useActionState(async (_: { ok: boolean; message: string } | null, data: FormData) => {
    if (data.get("intent") === "save") return saveManualTeamsAction(data);
    if (changes || data.get("intent") !== "confirm") return { ok: false, message: "Hãy lưu điều chỉnh trước khi chốt." };
    return confirmMatchTeamsAction(data);
  }, null);

  // Dispatch explicitly: React's form action resets uncontrolled fields even on a validation error.
  return <form className="form-stack" onSubmit={event => {
    event.preventDefault();
    if (pending) return;
    const button = (event.nativeEvent as SubmitEvent).submitter;
    if (!button) return;
    const data = new FormData(event.currentTarget, button);
    startTransition(() => submit(data));
  }} onChange={event => {
    const fields = event.currentTarget.querySelectorAll<HTMLSelectElement | HTMLInputElement>("select[name^=team_],input[name^=locked_]");
    setChanges(Array.from(fields).filter(field => field instanceof HTMLSelectElement
      ? field.value !== field.dataset.original : field.checked !== field.defaultChecked).length);
  }}>
    <input type="hidden" name="matchId" value={matchId} />
    <input type="hidden" name="versionId" value={versionId} />
    <fieldset key={generation} className="draft-fields" disabled={pending}>
      {children}
    </fieldset>
    <div className="team-draft-actions">
      <span role="status">{changes ? `Có ${changes} thay đổi chưa lưu. Lưu trước khi chốt đội hình.` :
        isAdmin ? "Chọn đội để di chuyển cầu thủ. Khóa để giữ người khi chia lại." : "Chọn đội để di chuyển cầu thủ."}</span>
      {changes > 0 && <button type="button" onClick={() => { reset(n => n + 1); setChanges(0); }} className="button secondary" disabled={pending}>Hoàn tác</button>}
      <button className="button secondary" type="submit" name="intent" value="save" disabled={!changes || pending}>Lưu đội hình nháp</button>
    </div>
    {result && !result.ok && <p role="alert" className="form-message error">{result.message}</p>}
    <div className="confirm-team-form">
      <div><strong>Chốt đội hình</strong><small>Chỉ chốt đội hình đã lưu.</small></div>
      <button type="submit" className="button primary" name="intent" value="confirm" disabled={!!changes || pending}>Xác nhận đội hình</button>
    </div>
  </form>;
}
