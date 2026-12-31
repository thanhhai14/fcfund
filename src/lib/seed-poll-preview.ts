import { roundedTier, scoreSeed } from "./seed-poll-score";

export type PollResult = ReturnType<typeof scoreSeed> & { previous: string | null; reason: string | null };
export type PollRating = { voter: string; target: string; tier: number };

export function previewResults(players: { id: string; previous: string | null; active: boolean }[], ratings: PollRating[]) {
  const grouped = new Map<string, {voterId: string; tier: number}[]>();
  for (const rating of ratings) {
    const list = grouped.get(rating.target) ?? [];
    list.push({ voterId: rating.voter, tier: rating.tier });
    grouped.set(rating.target, list);
  }
  return new Map(players.map(({id, previous, active}) => {
    const score = scoreSeed(id, grouped.get(id) ?? []);
    const reason = !active ? "Ngừng hoạt động" : score.tier === null ? "Không đủ phiếu" : null;
    return [id, { ...score, previous, reason }];
  }));
}

export function resultDisplay(result: PollResult, preview: boolean) {
  const previous = result.previous ? Number(result.previous.slice(-1)) : null;
  const inactive = result.reason === "Ngừng hoạt động";
  const tier = inactive ? null : preview ? roundedTier(result.sum, result.count) : result.tier;
  const delta = tier && previous ? previous - tier : 0;
  const status = inactive ? "Ngừng hoạt động" : result.reason ? "Thiếu phiếu" :
    !previous ? "Cấp mới" : delta > 0 ? "Tăng" : delta < 0 ? "Giảm" : "Giữ nguyên";
  return { previous, tier, delta, status };
}
