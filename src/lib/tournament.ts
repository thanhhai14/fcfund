import { z } from "zod";
import { teamColorForIndex } from "./constants";
import type { TeamDrawSnapshot } from "./team-draw-snapshot";
import { SEED_WEIGHT, type SeedTier } from "./seed-tier";

export const formats = { cup: "Loại trực tiếp", league: "Vòng tròn", groups: "Vòng bảng + loại trực tiếp" };
const score = z.number().int().min(0).max(99);
export const rulesSchema = z
  .object({
    format: z.enum(["cup", "league", "groups"]),
    size: z.union([z.literal(5), z.literal(7), z.literal(11)]),
    count: z.number().int().min(2).max(32),
    minimum: z.number().int().min(1),
    third: z.boolean(),
    suspendNext: z.boolean().optional(), // Old cups always applied the one-game suspension.
    yellow: z.number().int().min(0).max(1e9),
    red: z.number().int().min(0).max(1e9),
    venue: z.string().trim().max(120),
    legs: z.union([z.literal(1), z.literal(2)]),
  })
  .refine((r) => r.minimum <= r.size && (r.format !== "groups" || r.count >= 4));
export type Rules = z.infer<typeof rulesSchema>;
export type Player = { id: string; name: string; tier: SeedTier; keeper: boolean; avatar: number | null };
export type CupImage = { key: string; width: number; height: number };
export type Team = { logo?: CupImage; name: string; players: Player[]; color?: string; captainId?: string | null };

export type SquadProfile = { shirt: number | null; nickname: string | null };

export function squadNickname(name: string, nickname?: string | null) {
  const value = nickname?.trim().replace(/\s+/g, " ");
  return value && value.localeCompare(name.trim().replace(/\s+/g, " "), "vi", { sensitivity: "accent" }) !== 0
    ? value : null;
}

export function squadShirtLabel(number: number | null | undefined, keeper: boolean) {
  return [number != null ? "#" + number : "", keeper ? "GK" : ""].filter(Boolean).join(" · ");
}

export function scorePlayerLabel(name: string, profile?: SquadProfile) {
  return [squadShirtLabel(profile?.shirt, false), name, squadNickname(name, profile?.nickname)].filter(Boolean).join(" · ");
}

export function teamInitials(name: string) {
  const words = name.trim().replace(/^đội\s+/iu, "").split(/\s+/);
  return words.slice(0, 2).map(word => Array.from(word)[0]).join("").toLocaleUpperCase("vi");
}

export function configureTeams(t: Tournament, form: FormData) {
  const colors = form.getAll("teamColor");
  const captains = form.getAll("captain");
  if (colors.length !== t.teams.length || captains.length !== t.teams.length)
    throw new RuleError("Thiếu thiết lập đội.");
  const settings = t.teams.map((team, index) => {
    const color = colors[index], captain = captains[index];
    if (typeof color !== "string" || !/^#[a-f0-9]{6}$/i.test(color)) throw new RuleError("Màu áo không hợp lệ.");
    if (typeof captain !== "string" || (captain && !team.players.some(p => p.id === captain)))
      throw new RuleError("Đội trưởng phải là cầu thủ trong đội.");
    return { color: color.toUpperCase(), captainId: captain || null };
  });
  renameTournamentTeams(t, form.getAll("teamName"));
  t.teams = t.teams.map((team, i) => ({ ...team, ...settings[i] }));
}

export function renameTournamentTeams(t: Tournament, names: unknown[]) {
  if (!t.confirmed || !t.teams.length) throw new RuleError("Hãy xác nhận đội hình trước khi đổi tên đội.");
  const cleaned = names.map(name => typeof name === "string" ? name.trim().normalize("NFC") : "");
  if (cleaned.length !== t.teams.length || cleaned.some(name => !name || name.length > 40))
    throw new RuleError("Tên mỗi đội phải có từ 1 đến 40 ký tự.");
  if (new Set(cleaned.map(name => name.toLocaleLowerCase("vi"))).size !== cleaned.length)
    throw new RuleError("Tên các đội không được trùng nhau.");
  t.teams = t.teams.map((team, i) => ({ ...team, name: cleaned[i] }));
}

// Integer weight units keep the 80% GK contribution exact before division.
const FIELD_SEED_WEIGHT = 5;
const GK_SEED_WEIGHT = 4;

export function playersByTier<T extends Player>(players: T[], captainId?: string | null) {
  return [...players].sort((a, b) =>
    Number(b.id === captainId) - Number(a.id === captainId) ||
    Number(b.keeper) - Number(a.keeper) ||
    SEED_WEIGHT[b.tier] - SEED_WEIGHT[a.tier] || a.name.localeCompare(b.name, "vi"));
}

export function averageTournamentTeamSeed(team: Team) {
  const { score, weight } = team.players.reduce((total, player) => {
    const playerWeight = player.keeper ? GK_SEED_WEIGHT : FIELD_SEED_WEIGHT;
    return {
      score: total.score + SEED_WEIGHT[player.tier] * playerWeight,
      weight: total.weight + playerWeight,
    };
  }, { score: 0, weight: 0 });
  return weight ? score / weight : 0;
}

// Presentation only: don't persist profile edits back into the draw or team snapshots.
export function withTournamentIdentities(t: Tournament, profiles: ReadonlyMap<string, Pick<Player, "name" | "avatar">>): Tournament {
  function current(p: Player) {
    const profile = profiles.get(p.id);
    return profile ? { ...p, name: profile.name, avatar: profile.avatar } : p;
  }
  const team = (s: Team) => ({ ...s, players: s.players.map(current) });
  return { ...t, roster: t.roster.map(current), teams: t.teams.map(team), draw: t.draw.map(team) };
}

export function cupSnapshot(t: Tournament): TeamDrawSnapshot {
  return {
    runId: "cup-" + (t.drawRevision ?? 0),
    source: "ORIGINAL_DRAW",
    teams: t.draw.map((team, i) => ({
      id: String(i + 1),
      name: team.name,
      index: i + 1,
      color: team.color ?? teamColorForIndex(i + 1),
      goalkeeperCount: 1,
      members: team.players.map((p) => ({
        participantId: p.id,
        memberId: p.id,
        name: p.name,
        avatarVersion: p.avatar,
        seedTier: p.tier,
        assignedAsGoalkeeper: p.keeper,
        isLocked: false,
      })),
    })),
  };
}
export const resultSchema = z.object({
  score: z.tuple([score, score]),
  pens: z.tuple([score, score]).nullable(),
  goals: z
    .array(
      z.object({
        side: z.union([z.literal(0), z.literal(1)]),
        scorer: z.string().uuid(),
        own: z.boolean(),
        assist: z.string().uuid().nullable(),
      }),
    )
    .max(198),
  cards: z
    .array(z.object({ player: z.string().uuid(), kind: z.enum(["yellow", "second", "red", "both"]) }))
    .max(200),
  keepers: z.tuple([z.string().uuid(), z.string().uuid()]),
});
const forfeitSchema = z.strictObject({ forfeit: z.union([z.literal(0), z.literal(1)]) });
export type PlayedResult = z.infer<typeof resultSchema>;
export type Result = (PlayedResult & { forfeit?: never }) | (Omit<PlayedResult, "keepers"> & {
  forfeit: 0 | 1;
  keepers: [];
});
export type Tournament = {
  banner?: CupImage;
  drawRevision?: number;
  regulationsHtml?: string;
  regulationsSource?: "html" | "google_docs";
  regulationsDocumentId?: string;
  roster: Player[];
  confirmed: boolean;
  rules: Rules;
  teams: Team[];
  draw: Team[];
  order: number[];
  results: Record<string, Result>;
};
export class RuleError extends Error {}
export const cardNames = {
  yellow: "Vàng",
  second: "2 vàng → đỏ",
  red: "Đỏ trực tiếp",
  both: "Vàng + đỏ trực tiếp",
};
export function fine(kind: Result["cards"][number]["kind"], r: Rules) {
  return kind === "yellow" ? r.yellow : kind === "both" ? r.yellow + r.red : r.red;
}
export function shuffle<T>(items: T[], random: () => number) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function drawTeams(players: Player[], rules: Rules, random: () => number): Team[] {
  const { count, size } = rules;
  if (new Set(players.map((p) => p.id)).size !== players.length) throw new RuleError("Thành viên bị trùng.");
  if (players.length < count * size) throw new RuleError("Không đủ cầu thủ cho số đội đã chọn.");
  const keepers = players.filter((p) => p.keeper);
  if (keepers.length < count) throw new RuleError("Mỗi đội phải có một GK riêng.");
  // Try different GK assignments, tier ties and reserve distributions. No match history.
  let bestTierGap = Infinity,
    bestSeedGap = Infinity,
    selected: Team[] = [];
  for (let run = 0; run < 160; run++) {
    const assigned = shuffle(keepers, random).slice(0, count);
    const field = shuffle(
      players.filter((p) => !assigned.includes(p)),
      random,
    ).sort((a, b) => SEED_WEIGHT[b.tier] - SEED_WEIGHT[a.tier]);
    const teams = assigned.map((p, i) => ({
      name: "Đội " + (i < 26 ? String.fromCharCode(65 + i) : i + 1),
      color: teamColorForIndex(i + 1),
      players: [p],
    }));
    const totals = assigned.map((p) => GK_SEED_WEIGHT * SEED_WEIGHT[p.tier]);
    const weights = assigned.map(() => GK_SEED_WEIGHT);
    const top = assigned.map(() => 0);
    for (let i = 0; i < field.length; i += count) {
      const batch = field.slice(i, i + count);
      const order = shuffle(
        teams.map((_, j) => j),
        random,
      );
      // A reserve can raise or lower the average. Try alternative placements in the final, uneven batch.
      if (batch.length === count || run === 0)
        order.sort((a, b) => totals[a] / weights[a] - totals[b] / weights[b]);
      batch.forEach((p, k) => {
        const j = order[k];
        teams[j].players.push({ ...p, keeper: false });
        totals[j] += FIELD_SEED_WEIGHT * SEED_WEIGHT[p.tier];
        weights[j] += FIELD_SEED_WEIGHT;
        if (p.tier === "TIER_1") top[j]++;
      });
    }
    const spread = (v: number[]) => Math.max(...v) - Math.min(...v);
    const tierGap = spread(top);
    const seedGap = spread(teams.map(averageTournamentTeamSeed));
    if (tierGap < bestTierGap || (tierGap === bestTierGap && seedGap < bestSeedGap - 1e-9)) {
      bestTierGap = tierGap;
      bestSeedGap = seedGap;
      selected = teams;
    }
  }
  return selected;
}

export type Fixture = {
  id: string;
  round: string;
  group: string;
  sides: number[];
  result?: Result;
  labels: string[];
};
export function winner(m: Fixture) {
  if (!m.result) return -1;
  const [a, b] = m.result.pens ?? m.result.score;
  return m.sides[a > b ? 0 : 1];
}

function table(ids: number[], games: Fixture[], teams: Team[]) {
  const rows = ids.map((id) => ({
    id,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    gd: 0,
    points: 0,
    fair: 0,
  }));
  const index = new Map(rows.map((row) => [row.id, row]));
  for (const {
    sides: [a, b],
    result,
  } of games) {
    if (!result || !index.has(a) || !index.has(b)) continue;
    [a, b].forEach((id, i) => {
      const row = index.get(id)!;
      const x = result.score[i],
        y = result.score[1 - i];
      row.played++;
      row.gf += x;
      row.ga += y;
      row.gd += x - y;
      if (x > y) {
        row.won++;
        row.points += 3;
      } else if (x === y) {
        row.drawn++;
        row.points++;
      } else row.lost++;
      for (const c of result.cards)
        if (teams[id].players.some((p) => p.id === c.player))
          row.fair -= { yellow: 1, second: 3, red: 4, both: 5 }[c.kind];
    });
  }
  return rows;
}

export function standings(ids: number[], games: Fixture[], teams: Team[]) {
  const rows = table(ids, games, teams);
  function resolve(tied: typeof rows): typeof rows {
    if (tied.length < 2) return tied;
    const mini = table(
      tied.map((r) => r.id),
      games,
      teams,
    );
    const ranks = new Map(mini.map((r) => [r.id, r]));
    const compare = (a: (typeof rows)[number], b: (typeof rows)[number]) => {
      const x = ranks.get(a.id)!,
        y = ranks.get(b.id)!;
      return y.points - x.points || y.gd - x.gd || y.gf - x.gf;
    };
    tied.sort(compare);
    if (!compare(tied[0], tied[tied.length - 1]))
      return tied.sort(
        (a, b) => b.gd - a.gd || b.gf - a.gf || b.fair - a.fair || ids.indexOf(a.id) - ids.indexOf(b.id),
      );
    const blocks: (typeof rows)[] = [];
    for (const row of tied) {
      if (!blocks.length || compare(blocks[blocks.length - 1][0], row)) blocks.push([]);
      blocks[blocks.length - 1].push(row);
    }
    return blocks.flatMap(resolve);
  }
  return [...new Set(rows.map((r) => r.points))]
    .sort((a, b) => b - a)
    .flatMap((n) => resolve(rows.filter((r) => r.points === n)));
}

function roundRobin(ids: number[], group: string, t: Tournament) {
  const ring = [...ids];
  if (ring.length % 2) ring.push(-1);
  const games: Fixture[] = [];
  for (let l = 0; l < t.rules.legs; l++)
    for (let r = 0; r < ring.length - 1; r++) {
      const n = l * (ring.length - 1) + r + 1;
      for (let i = 0; i < ring.length / 2; i++) {
        const sides = [ring[i], ring[ring.length - 1 - i]];
        if (sides.includes(-1)) continue;
        if (l) sides.reverse();
        const id = "g" + group + "-" + n + "-" + i;
        games.push({ id, sides, group, round: "Vòng " + n, labels: [], result: t.results[id] });
      }
      ring.splice(1, 0, ring.pop()!);
    }
  return games;
}

export function manualScheduleOrder(values: FormDataEntryValue[], teamCount: number) {
  if (values.length !== teamCount || values.some(value => typeof value !== "string" || !/^\d{1,2}$/.test(value)))
    throw new RuleError("Hãy chọn đội cho tất cả các vị trí.");
  const order = values.map(Number);
  if (new Set(order).size !== teamCount || order.some(index => index >= teamCount))
    throw new RuleError("Mỗi đội chỉ được chọn một lần.");
  return order;
}

export function openingScheduleSlots(t: Tournament) {
  const order = t.teams.map((_, i) => i);
  const { rounds, tables, games } = schedule({ ...t, order, results: {} });
  if (t.rules.format === "cup") {
    return [{ label: "Vòng mở màn", entries: (rounds[0] ?? []).map(match => ({
      positions: match.sides.filter(index => index >= 0), idle: "Miễn vòng đầu",
    })) }];
  }
  return tables.map(({ group, rows }) => {
    const pairs = games.filter(game => game.group === group && game.round === "Vòng 1").map(game => game.sides);
    const used = new Set(pairs.flat());
    return {
      label: group === "Chung" ? "Vòng 1" : "Bảng " + group + " · Vòng 1",
      entries: [...pairs, ...rows.filter(row => !used.has(row.id)).map(row => [row.id])]
        .map(positions => ({ positions, idle: "Nghỉ vòng 1" })),
    };
  });
}

export function hasTeamResults(t: Tournament, index: number) {
  return schedule(t).games.some(game => game.result && game.sides.includes(index));
}

export function changeTeamPlayer(t: Tournament, index: number, player: Player, outgoing?: string) {
  const team = t.teams[index];
  if (!team || hasTeamResults(t, index)) throw new RuleError("Đội không hợp lệ hoặc đã có kết quả thi đấu.");
  if (t.roster.some(p => p.id === player.id) || t.teams.some(team => team.players.some(p => p.id === player.id)))
    throw new RuleError("Cầu thủ đã có trong giải.");
  const slot = outgoing ? team.players.findIndex(p => p.id === outgoing) : -1;
  if (outgoing && slot < 0) throw new RuleError("Cầu thủ được thay không thuộc đội này.");
  if (slot < 0 && t.roster.length >= 500)
    throw new RuleError("Giải đã đạt giới hạn 500 cầu thủ.");
  const incoming = { ...player, keeper: slot >= 0 && team.players[slot].keeper };
  if (slot >= 0) {
    if (team.captainId === outgoing) team.captainId = null;
    team.players[slot] = incoming;
    t.roster = t.roster.filter(p => p.id !== outgoing);
  } else team.players.push(incoming);
  t.roster.push(incoming);
}

export function schedule(t: Tournament) {
  const { rules, order } = t;
  const games: Fixture[] = [];
  const groups =
    !order.length || rules.format === "cup"
      ? []
      : rules.format === "league"
        ? [order]
        : [order.filter((_, i) => i % 2 === 0), order.filter((_, i) => i % 2 === 1)];
  const tables = groups.map((ids, i) => {
    const group = groups.length === 1 ? "Chung" : i ? "B" : "A";
    const matches = roundRobin(ids, group, t);
    games.push(...matches);
    return { group, rows: standings(ids, matches, t.teams) };
  });
  games.sort((a, b) => Number(a.round.slice(5)) - Number(b.round.slice(5)));
  const ready = games.every((g) => g.result);
  let slots = order.map((team) => ({ team, label: "" }));
  if (rules.format === "groups" && tables.length) {
    slots = [
      [0, 0],
      [1, 1],
      [1, 0],
      [0, 1],
    ].map(([g, i]) => ({
      team: ready ? tables[g].rows[i].id : -1,
      label: (i ? "Nhì " : "Nhất ") + tables[g].group,
    }));
  }
  if (rules.format === "league") slots = [];
  // Spread byes over separate ties. A bye is not a played match or a suspension served.
  const rounds: Fixture[][] = [];
  const width = 2 ** Math.ceil(Math.log2(slots.length));
  const byes = width - slots.length;
  for (let i = 0; i < byes; i++) slots.splice(2 * i + 1, 0, { team: -2, label: "Miễn vòng" });
  while (slots.length > 1) {
    const round =
      slots.length === 2
        ? "Chung kết"
        : slots.length === 4
          ? "Bán kết"
          : slots.length === 8
            ? "Tứ kết"
            : "Vòng " + slots.length + " đội";
    const next: typeof slots = [],
      block: Fixture[] = [];
    const losers: typeof slots = [];
    for (let i = 0; i < slots.length; i += 2) {
      const pair = slots.slice(i, i + 2);
      const id = "k" + slots.length + "-" + i / 2;
      const m = {
        id,
        round,
        group: "",
        sides: pair.map((s) => s.team),
        labels: pair.map((s) => s.label),
        result: t.results[id],
      };
      block.push(m);
      if (m.sides.includes(-2)) {
        next.push(pair[0]);
        continue;
      }
      games.push(m);
      const win = winner(m);
      next.push({ team: win, label: "Thắng " + round + " " + (i / 2 + 1) });
      losers.push({ team: win < 0 ? -1 : m.sides.find((x) => x !== win)!, label: "Thua BK " + (i / 2 + 1) });
    }
    if (slots.length === 4 && rules.third && losers.length === 2) {
      games.push({
        id: "third",
        round: "Tranh hạng ba",
        group: "",
        sides: losers.map((s) => s.team),
        labels: losers.map((s) => s.label),
        result: t.results.third,
      });
    }
    rounds.push(block);
    slots = next;
  }
  const complete = !!games.length && games.every((m) => m.result);
  return {
    games,
    tables,
    rounds,
    complete,
    champion: complete ? (rules.format === "league" ? tables[0].rows[0].id : slots[0].team) : -1,
  };
}

export function eligibility(t: Tournament, games: Fixture[], m: Fixture) {
  const previous = games.slice(
    0,
    games.findIndex((g) => g.id === m.id),
  );
  const banned = new Set<string>();
  let blocked = m.sides.some((x) => x < 0) ? "Chờ xác định cặp đấu." : "";
  const shortTeams: number[] = [];
  for (const team of m.sides) {
    if (team < 0) continue;
    const last = previous.filter((g) => g.sides.includes(team)).at(-1);
    if (last && !last.result) blocked = "Cần nhập kết quả trận trước của đội.";
    if (t.rules.suspendNext !== false) {
      for (const c of last?.result?.cards ?? []) if (c.kind !== "yellow") banned.add(c.player);
    }
    if (t.teams[team].players.filter((p) => !banned.has(p.id)).length < t.rules.minimum)
      shortTeams.push(team);
  }
  if (shortTeams.length === 2) blocked = "Cả hai đội đều không đủ quân số tối thiểu.";
  return { banned, blocked, shortTeams };
}

export function record(t: Tournament, id: string, payload: unknown) {
  const { games } = schedule(t);
  const m = games.find((g) => g.id === id);
  if (!m || m.result) throw new RuleError("Trận không hợp lệ hoặc đã có kết quả.");
  const { banned, blocked, shortTeams } = eligibility(t, games, m);
  if (blocked) throw new RuleError(blocked);
  if (payload && typeof payload === "object" && "forfeit" in payload) {
    const parsed = forfeitSchema.safeParse(payload);
    if (!parsed.success) throw new RuleError("Chỉ chọn đội bị xử thua, không nhập thêm sự kiện trận đấu.");
    const { forfeit } = parsed.data;
    if (shortTeams.includes(m.sides[1 - forfeit])) throw new RuleError("Đội thắng không đủ quân số tối thiểu.");
    t.results[id] = {
      forfeit, score: forfeit === 0 ? [0, 3] : [3, 0],
      pens: null, keepers: [], goals: [], cards: [],
    };
    return;
  }
  if (shortTeams.length) throw new RuleError("Không đủ quân số tối thiểu theo điều lệ.");
  const parsed = resultSchema.safeParse(payload);
  if (!parsed.success) throw new RuleError("Kiểm tra tỷ số, GK và sự kiện trận đấu.");
  const r = parsed.data;
  const eligible = (side: number, player: string) =>
    !banned.has(player) && t.teams[m.sides[side]].players.some((p) => p.id === player);
  if (r.keepers.some((p, i) => !eligible(i, p))) throw new RuleError("GK phải thuộc đội và không bị treo giò.");
  const needPens = !m.group && r.score[0] === r.score[1];
  if (needPens !== !!r.pens || (r.pens?.[0] === r.pens?.[1] && r.pens !== null))
    throw new RuleError("Chỉ nhập luân lưu khi hòa ở vòng loại trực tiếp và phải có đội thắng.");
  if (r.score.some((n, i) => n !== r.goals.filter((g) => g.side === i).length))
    throw new RuleError("Số bàn không khớp tỷ số.");
  for (const g of r.goals) {
    if (
      !eligible(g.own ? 1 - g.side : g.side, g.scorer) ||
      (g.assist && (g.own || g.assist === g.scorer || !eligible(g.side, g.assist)))
    )
      throw new RuleError("Người ghi bàn hoặc kiến tạo không hợp lệ.");
  }
  if (
    new Set(r.cards.map((c) => c.player)).size !== r.cards.length ||
    r.cards.some((c) => !eligible(0, c.player) && !eligible(1, c.player))
  )
    throw new RuleError("Mỗi cầu thủ hợp lệ chỉ chọn một mức thẻ trong trận.");
  t.results[id] = r;
}

export function undo(t: Tournament, id: string) {
  const { games } = schedule(t);
  const i = games.findIndex((m) => m.id === id && m.result);
  if (i < 0) throw new RuleError("Trận chưa có kết quả.");
  const m = games[i];
  if (
    games.slice(i + 1).some((g) => g.result && ((m.group && !g.group) || g.sides.some((s) => m.sides.includes(s))))
  )
    throw new RuleError("Hãy hủy kết quả các trận phụ thuộc trước.");
  delete t.results[id];
}
