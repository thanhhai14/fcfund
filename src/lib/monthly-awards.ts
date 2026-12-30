import { calculateAdjustedFormScore, FORM_SCORE_MIN_SAMPLE } from "./form-score";
import { calendarMonth } from "./match-calendar";

export type PeriodParams = { period?: string; from?: string; to?: string; year?: string; month?: string };

export function awardPeriod(params: PeriodParams, today: string) {
  const current = today.slice(0, 7);
  const valid = (value?: string) => typeof value === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value) ? value : current;
  const period = params.period === "year" || params.period === "range" ? params.period : "month";
  const year = typeof params.year === "string" && /^[1-9]\d{3}$/.test(params.year) ? params.year : current.slice(0, 4);
  const month = valid(params.month);
  const a = period === "year" ? year + "-01" : period === "range" ? valid(params.from) : month;
  const b = period === "year" ? year + "-12" : period === "range" ? valid(params.to) : month;
  const [from, to] = [a, b].sort();
  const last = calendarMonth(to).days.at(-1)!;
  const format = (v: string) => v.slice(5) + "/" + v.slice(0, 4);
  const label = period === "year" ? "Năm " + year : from === to ? "Tháng " + format(from) : format(from) + " → " + format(to);
  const query = period === "year" ? "period=year&year=" + year :
    period === "range" ? "period=range&from=" + from + "&to=" + to : "month=" + month;
  return { period, from, to, label, query, start: from + "-01", end: last < today ? last : today };
}

type Appearance = {
  id: string;
  name: string;
  avatar: Date | null;
  placement: number | null;
  score: number;
  result: "WIN" | "LOSS" | "UNRANKED";
};

type Penalty = Pick<Appearance, "id" | "name" | "avatar"> & {
  typeId: string; icon: string; color: string | null; quantity: number;
};
type Mark = Pick<Penalty, "typeId" | "color" | "icon" | "quantity">;

export function awardPlaces<T extends { rank: number; id: string }>(sorted: T[], viewer?: string | null) {
  const top = sorted.filter(p => p.rank <= 10);
  const own = viewer ? sorted.find(p => p.id === viewer) : undefined;
  return { top, own, showOwn: !!viewer && (!own || own.rank > 10) };
}

// Input is ordered newest first, including the creation order of same-day games.
export function monthlyAwards(rows: Appearance[], penalties: Penalty[] = []) {
  const players = new Map<string, {
    id: string; name: string; avatar: Date | null;
    marks: Map<string, Mark>; scores: number[]; first: number; run: number; best: number;
  }>();
  function ensure({ id, name, avatar }: Pick<Appearance, "id" | "name" | "avatar">) {
    if (!players.has(id)) players.set(id, { id, name, avatar, marks: new Map(), scores: [], first: 0, run: 0, best: 0 });
    return players.get(id)!;
  }
  for (const { typeId, icon, color, quantity, ...identity } of penalties) {
    const { marks } = ensure(identity);
    marks.set(typeId, { typeId, icon, color, quantity: (marks.get(typeId)?.quantity ?? 0) + quantity });
  }
  for (const row of rows) {
    if (row.result === "UNRANKED") continue;
    const player = ensure(row);
    player.scores.push(row.score);
    if (row.placement === 1) player.first++;
    player.run = row.result === "WIN" ? player.run + 1 : 0;
    player.best = Math.max(player.best, player.run);
  }
  const entries = [...players.values()].map(({ id, name, avatar, marks, scores, first, best }) => ({
    marks: [...marks.values()], contribution: [...marks.values()].reduce((sum, m) => sum + m.quantity, 0),
    id, name, avatar, first, best, played: scores.length,
    form: scores.length >= FORM_SCORE_MIN_SAMPLE
      ? calculateAdjustedFormScore(scores).formScore / 100 : null,
  }));
  function rankAll(key: "first" | "played" | "best" | "form" | "contribution") {
    const fewerGames = key === "first" || key === "form" || key === "contribution";
    type Result = { value: number; played: number };
    const compare = (a: Result, b: Result) =>
      b.value - a.value || (fewerGames ? a.played - b.played : 0);
    const sorted = entries.flatMap(player => {
      const value = player[key];
      return value === null || (key !== "form" && !value) ? [] : [{ ...player, value }];
    }).sort((a, b) => compare(a, b) || a.name.localeCompare(b.name, "vi"));
    let rank = 0;
    return sorted.map((player, index) => {
      if (index === 0 || compare(sorted[index - 1], player) !== 0) rank = index + 1;
      return { ...player, rank };
    });
  }
  return { count: entries.length, first: rankAll("first"), played: rankAll("played"), best: rankAll("best"), form: rankAll("form"), contribution: rankAll("contribution") };
}
