import { z } from "zod";

export const ballotInput = z.object({
  pollId: z.uuid(),
  revision: z.number().int().min(0),
  submit: z.boolean(),
  choices: z.record(z.uuid(), z.number().int().min(0).max(7)),
}).strict();
export type BallotInput = z.infer<typeof ballotInput>;

export function ballotIssue(input: BallotInput, roster: string[], saved?: {
  revision: number; submittedAt: Date | null;
}) {
  if (saved?.submittedAt) return "Đã gửi phiếu, không thể thay đổi.";
  if ((saved?.revision ?? 0) !== input.revision) return "Phiếu đã thay đổi ở nơi khác. Hãy tải lại trang.";
  const ids = new Set(roster);
  if (Object.keys(input.choices).some(id => !ids.has(id))) return "Có thành viên ngoài danh sách.";
  if (input.submit && roster.some(id => !Object.hasOwn(input.choices, id)))
    return "Hãy chọn Tier hoặc Chưa rõ cho từng người.";
  return null;
}
