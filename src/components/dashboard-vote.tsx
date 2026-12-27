"use client";

import { useState } from "react";
import { MutationForm, SubmitButton } from "./mutation-form";
import type { MatchRsvpResult } from "@/app/(app)/matches/actions";

export function DashboardVote({ matchId, initial, keeper, action }: {
  matchId: string; initial: "GOING" | "NOT_GOING" | null; keeper: boolean;
  action: (data: FormData) => Promise<MatchRsvpResult>;
}) {
  const [status, setStatus] = useState(initial);
  const [available, setAvailable] = useState(keeper);
  const going = status === "GOING";
  const unchanged = status === initial && (!going || available === keeper);
  return <MutationForm action={action} className="dashboard-vote">
    <input type="hidden" name="matchId" value={matchId} />
    <div role="group" aria-label="Bình chọn tham gia">
      <label><input type="radio" name="status" value="GOING" required checked={going} onChange={() => setStatus("GOING")} />Tham gia</label>
      <label><input type="radio" name="status" value="NOT_GOING" required checked={status === "NOT_GOING"} onChange={() => setStatus("NOT_GOING")} />Không tham gia</label>
    </div>
    {going && <label className="check-field"><input type="checkbox" name="goalkeeperAvailable" checked={available}
      onChange={e => setAvailable(e.target.checked)} />Có thể làm GK</label>}
    <SubmitButton disabled={unchanged}>{initial ? "Cập nhật bình chọn" : "Gửi bình chọn"}</SubmitButton>
  </MutationForm>;
}
