import { calculateAdjustedFormScore, FORM_SCORE_MIN_SAMPLE } from "./form-score";

type Appearance = {
  id: string;
  name: string;
  avatar: Date | null;
  placement: number | null;
  score: number;
  result: "WIN" | "LOSS" | "UNRANKED";
};

// Input is ordered newest first, including the creation order of same-day games.
export function monthlyAwards(rows: Appearance[]) {
  const players = new Map<string, {
    id: string; name: string; avatar: Date | null;
    scores: number[]; first: number; run: number; best: number;
  }>();
  for (const row of rows) {
    if (row.result === "UNRANKED") continue;
    const { id, name, avatar } = row;
    const player = players.get(id) ?? { id, name, avatar, scores: [] as number[], first: 0, run: 0, best: 0 };
    player.scores.push(row.score);
    if (row.placement === 1) player.first++;
    player.run = row.result === "WIN" ? player.run + 1 : 0;
    player.best = Math.max(player.best, player.run);
    players.set(id, player);
  }
  const entries = [...players.values()].map(({ id, name, avatar, scores, first, best }) => ({
    id, name, avatar, first, best, played: scores.length,
    form: scores.length >= FORM_SCORE_MIN_SAMPLE
      ? calculateAdjustedFormScore(scores.slice(0, 10)).formScore / 100 : null,
  }));
  function top(key: "first" | "played" | "best" | "form") {
    const sorted = entries.flatMap(player => {
      const value = player[key];
      return value === null || (key !== "form" && !value) ? [] : [{ ...player, value }];
    }).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "vi"));
    let rank = 0;
    return sorted.flatMap((player, index) => {
      if (player.value !== sorted[index - 1]?.value) rank = index + 1;
      return rank <= 3 ? [{ ...player, rank }] : [];
    });
  }
  return { count: entries.length, first: top("first"), played: top("played"), best: top("best"), form: top("form") };
}
