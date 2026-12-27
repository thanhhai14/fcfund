import { calculateAdjustedFormScore } from "./form-score";
import type { FormEvent } from "./match-form-stats";

export type RankedPlayer = {
  matchId: string; teamId: string; memberId: string; name: string;
  placement: number; avatar: number | null;
};

type Pair = Pick<RankedPlayer, "memberId" | "name" | "avatar"> & {
  played: number; higher: number; equal: number; lower: number; won: number;
};

export function pairRankings(memberId: string, rows: RankedPlayer[]) {
  const own = new Map(rows.filter(r => r.memberId === memberId).map(r => [r.matchId, r]));
  const partners = new Map<string, Pair>();
  const rivals = new Map<string, Pair>();
  for (const row of rows) {
    const player = own.get(row.matchId);
    if (!player || row.memberId === memberId) continue;
    const group = row.teamId === player.teamId ? partners : rivals;
    const pair = group.get(row.memberId) ?? {
      memberId: row.memberId, name: row.name, avatar: row.avatar,
      played: 0, higher: 0, equal: 0, lower: 0, won: 0,
    };
    pair.played++;
    if (player.placement === 1) pair.won++;
    if (player.placement < row.placement) pair.higher++;
    else if (player.placement > row.placement) pair.lower++;
    else pair.equal++;
    group.set(row.memberId, pair);
  }
  function rank(group: Map<string, Pair>, key: "won" | "lower") {
    return [...group.values()].filter(pair => pair.played >= 3)
      .sort((a,b) => b[key] / b.played - a[key] / a.played || b.played - a.played || a.name.localeCompare(b.name, "vi"));
  }
  return { partners: rank(partners, "won"), rivals: rank(rivals, "lower") };
}

export function performanceSummary(events: FormEvent[], today: string) {
  const ordered = [...events].sort((a,b) => b.playedOn.localeCompare(a.playedOn)
    || b.createdAt.getTime() - a.createdAt.getTime() || b.matchId.localeCompare(a.matchId));
  const recent = ordered.slice(0,10);
  const score = (rows: FormEvent[]) => rows.length
    ? Math.round(calculateAdjustedFormScore(rows.slice(0,10).map(r => r.score)).formScore / 100) : null;
  let wins = 0, losses = 0, winRun = 0, lossRun = 0;
  for (const row of recent) {
    wins = row.result === "WIN" ? wins + 1 : 0;
    losses = row.result === "LOSS" ? losses + 1 : 0;
    winRun = Math.max(winRun, wins);
    lossRun = Math.max(lossRun, losses);
  }
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(today.slice(0,7) + "-01T00:00:00Z");
    date.setUTCMonth(date.getUTCMonth() - 5 + index);
    const month = date.toISOString().slice(0,7);
    const history = ordered.filter(e => e.playedOn <= today && e.playedOn.slice(0,7) <= month);
    return { month, score: score(history), count: history.filter(e => e.playedOn.startsWith(month)).length };
  });
  return { recent, months, winRun, lossRun, score: score(recent),
    wins: recent.filter(e => e.result === "WIN").length,
    first: recent.filter(e => e.placement === 1).length };
}
