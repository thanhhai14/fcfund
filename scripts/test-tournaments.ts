import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { optimizeTeamLogo } from "../src/lib/client-image";
import { encodeTournamentImage } from "../src/lib/tournament-image";
import { compareCupSeeds } from "../src/lib/seed-tier";
import { newTournamentCode, normalizeTournamentCode } from "../src/lib/tournament-code";
import { tournamentStats } from "../src/lib/tournament-stats";
import { formatWholeVnd, MAX_TOURNAMENT_FINE, parseMoneyVnd, parsePositiveVnd } from "../src/lib/positive-vnd";
import { sanitizeTournamentRegulations } from "../src/lib/sanitize-tournament-regulations";
import { MAX_REGULATIONS_LENGTH, googleDocumentId, drivePreviewUrl } from "../src/lib/tournament-regulations";
import {
  drawTeams,
  manualScheduleOrder,
  openingScheduleSlots,
  renameTournamentTeams,
  configureTeams,
  squadShirtLabel,
  squadNickname,
  scorePlayerLabel,
  teamInitials,
  cupSnapshot,
  withTournamentIdentities,
  changeTeamPlayer,
  averageTournamentTeamSeed,
  playersByTier,
  eligibility,
  record,
  undo,
  fine,
  schedule,
  standings,
  type Rules,
  type Tournament,
  type Fixture,
  type PlayedResult,
} from "../src/lib/tournament";

const parseFine = (value: unknown) => parsePositiveVnd(value, MAX_TOURNAMENT_FINE);
assert.equal(squadShirtLabel(0, false), "#0");
assert.equal(squadShirtLabel(10, false), "#10");
assert.equal(squadShirtLabel(1, true), "#1 · GK");
assert.equal(squadShirtLabel(null, true), "GK");
assert.equal(squadShirtLabel(undefined, false), "");
assert.equal(squadNickname("Võ Thọ", "  võ   THỌ  "), null);
assert.equal(squadNickname("Võ Thọ", "   "), null);
assert.equal(squadNickname("Võ Thọ", null), null);
assert.equal(scorePlayerLabel("Võ Thọ", { shirt: 10, nickname: "Thọ Messi" }), "#10 · Võ Thọ · Thọ Messi");
assert.equal(scorePlayerLabel("Võ Thọ", { shirt: 0, nickname: "võ thọ" }), "#0 · Võ Thọ");
assert.equal(scorePlayerLabel("Võ Thọ", { shirt: null, nickname: "Thọ Messi" }), "Võ Thọ · Thọ Messi");
assert.equal(scorePlayerLabel("Võ Thọ"), "Võ Thọ");
assert.equal(teamInitials("Đội A"), "A");
assert.equal(teamInitials("Sói Cam"), "SC");
assert.equal(squadNickname("Võ Thọ", "  Thọ  Messi "), "Thọ Messi");
const rosterRows = [
  { name: "An", tier: "TIER_7" }, { name: "Duy", tier: "TIER_1" }, { name: "Bảo", tier: "TIER_1" },
] as const;
const sortedNames = (sort: string) => [...rosterRows].sort((a,b) => compareCupSeeds(a,b,sort)).map(p => p.name);
assert.deepEqual(sortedNames("tier"), ["Bảo", "Duy", "An"]);
assert.deepEqual(sortedNames("low"), ["An", "Bảo", "Duy"]);
assert.deepEqual(sortedNames("name"), ["An", "Bảo", "Duy"]);
assert.deepEqual(sortedNames("reverse"), ["Duy", "Bảo", "An"]);
const docId = "example_123-ABC";
for (const link of [
  `https://docs.google.com/document/d/${docId}/preview?tab=t.0`,
  `https://docs.google.com/document/u/1/d/${docId}/edit#heading=h.123`,
  `https://drive.google.com/file/d/${docId}/view?usp=sharing`,
  drivePreviewUrl(docId),
]) assert.equal(googleDocumentId(link), docId);
for (const host of ["http://docs.google.com", "https://docs.google.com.evil.test", "https://other@docs.google.com"]) {
  assert.equal(googleDocumentId(host + "/document/d/" + docId), null);
}
assert.equal(googleDocumentId("https://docs.google.com/document/d/e/123456789012/pub"), null);
assert.equal(googleDocumentId("https://drive.google.com/open?id=123456789012"), null);
assert.equal(drivePreviewUrl("../invalid/path"), "");
assert.equal(sanitizeTournamentRegulations("Điều 1\nA < B & C"), "Điều 1<br />\nA &lt; B &amp; C");
assert.equal(sanitizeTournamentRegulations(""), "");
assert.equal(sanitizeTournamentRegulations(null), null);
assert.equal(sanitizeTournamentRegulations("x".repeat(MAX_REGULATIONS_LENGTH + 1)), null);
assert.equal(
  sanitizeTournamentRegulations('<h2 class="custom">Điều 1</h2><ul><li><strong>Thể thức</strong></li></ul><a href="https://example.com">Lịch</a>'),
  '<h2>Điều 1</h2><ul><li><strong>Thể thức</strong></li></ul><a href="https://example.com">Lịch</a>',
);
assert.equal(
  sanitizeTournamentRegulations('<script>ignored</script><iframe>ignored</iframe><p onclick="ignored()">Điều 2</p><a href="javascript:ignored()">Lịch</a>'),
  "<p>Điều 2</p><a>Lịch</a>",
);
assert.equal(formatWholeVnd(50000), "50.000");
assert.equal(parseMoneyVnd("50.000"), 50000);
assert.equal(parseMoneyVnd("1250000"), 1250000);
assert.equal(parseMoneyVnd("0", true), 0);
assert.equal(parseMoneyVnd("0"), null);
assert.equal(parseMoneyVnd("1.001", true, 1000), null);
for (const invalid of ["", "1.5", "-100", "20,000", "1.23.000", "2e3", "9007199254740992"]) {
  assert.equal(parseMoneyVnd(invalid, true), null);
}
assert.equal(parseFine("50000"), 50000);
assert.equal(parseFine("50.000"), 50000);
assert.equal(parseFine("1.000.000.000"), MAX_TOURNAMENT_FINE);
for (const value of [null, "", "0", "-50000", "+50000", "5.5", "5,5", "50,000", "1e3", "1.000.000.001", "50000\n"]) {
  assert.equal(parseFine(value), null);
}

for (let i = 0; i < 100; i++) {
  const code = newTournamentCode();
  assert.match(code, /^(?=.*[A-Z])(?=.*[2-9])[A-HJ-NP-Z2-9]{3}$/);
  assert.equal(normalizeTournamentCode(code.toLowerCase()), code);
}
for (const invalid of ["", "ABC", "123", "A7", "A7K/", "A7K9", "A0O"]) {
  assert.equal(normalizeTournamentCode(invalid), null);
}

function setup(
  count: number,
  format: Rules["format"] = "cup",
  size: Rules["size"] = 5,
  legs: Rules["legs"] = 1,
): Tournament {
  const rules = {
    count,
    format,
    size,
    minimum: size - 1,
    third: true,
    legs,
    yellow: 20000,
    red: 50000,
    venue: "",
  };
  const roster = Array.from({ length: count * size + 1 }, (_, i) => ({
    id: randomUUID(),
    name: "P" + i,
    tier: i % 3 === 0 ? ("TIER_1" as const) : ("TIER_4" as const),
    keeper: i < count,
    avatar: null,
  }));
  const teams = drawTeams(roster, rules, Math.random);
  assert(teams.every((team) => team.players.length >= size && team.players.filter((p) => p.keeper).length === 1));
  assert.equal(new Set(teams.flatMap((team) => team.players.map((p) => p.id))).size, roster.length);
  return {
    teams,
    rules,
    roster,
    results: {},
    draw: structuredClone(teams),
    confirmed: true,
    order: teams.map((_, i) => i),
  };
}
function blank(t: Tournament, m: Fixture): PlayedResult {
  return {
    score: [0, 0],
    pens: m.group ? null : [4, 3],
    goals: [],
    cards: [],
    keepers: [t.teams[m.sides[0]].players[0].id, t.teams[m.sides[1]].players[0].id],
  };
}
for (const forfeit of [0, 1] as const) {
  const cup = setup(4);
  const [first, second] = schedule(cup).games;
  const loser = first.sides[forfeit], victor = first.sides[1 - forfeit];
  assert.throws(() => record(cup, first.id, { forfeit: 2 }));
  assert.throws(() => record(cup, first.id, { forfeit, ...blank(cup, first) }));
  assert.throws(() => record(cup, first.id, { ...blank(cup, first), score: [3, 0], pens: null }), /Số bàn/);
  record(cup, first.id, { forfeit });
  assert.throws(() => record(cup, first.id, { forfeit }));
  assert.throws(() => record(cup, schedule(cup).games.at(-1)!.id, { forfeit }), /Chờ xác định/);
  record(cup, second.id, { forfeit });
  const bracket = schedule(cup);
  assert.equal(bracket.games.at(-1)!.sides[0], victor);
  assert.equal(bracket.games.find(g => g.id === "third")!.sides[0], loser);
  assert(tournamentStats(cup).every(p => !p.goals && !p.assists && !p.own && !p.fee));
  undo(cup, first.id);
  assert.equal(schedule(cup).games.at(-1)!.sides[0], -1);
  for (const format of ["groups", "league"] as const) {
    const competition = setup(4, format);
    const game = schedule(competition).games[0];
    record(competition, game.id, { forfeit });
    const rows = schedule(competition).tables.flatMap(table => table.rows);
    const winning = rows.find(row => row.id === game.sides[1 - forfeit])!;
    assert.deepEqual([winning.points, winning.gf, winning.gd], [3, 3, 3]);
    assert.equal(rows.find(row => row.id === game.sides[forfeit])!.gd, -3);
  }
}
const shortage = setup(2, "league", 5, 2);
shortage.rules.minimum = 5;
const [leg1, leg2] = schedule(shortage).games;
const shortTeam = shortage.teams.findIndex(team => team.players.length === 5);
const shortSide = leg2.sides.indexOf(shortTeam);
assert.throws(() => record(shortage, leg2.id, { forfeit: shortSide }), /trận trước/);
const opening = blank(shortage, leg1);
opening.cards.push({ player: shortage.teams[shortTeam].players[1].id, kind: "red" });
record(shortage, leg1.id, opening);
assert.throws(() => record(shortage, leg2.id, blank(shortage, leg2)), /quân số/);
assert.throws(() => record(shortage, leg2.id, { forfeit: 1 - shortSide }), /quân số/);
record(shortage, leg2.id, { forfeit: shortSide });
assert.equal(schedule(shortage).complete, true);

for (const [format, counts] of [["cup", [2,3,4,5,8]], ["league", [2,3,4,5]], ["groups", [4,5,7,8]]] as const) {
  for (const count of counts) {
    const t = setup(count, format);
    const slots = openingScheduleSlots(t);
    const positions = slots.flatMap(group => group.entries.flatMap(entry => entry.positions));
    assert.deepEqual([...positions].sort((a, b) => a - b), t.order);
    t.order = manualScheduleOrder([...t.order].reverse().map(String), count);
    const { games, rounds } = schedule(t);
    const actual = format === "cup"
      ? rounds[0].map(match => match.sides.filter(index => index >= 0))
      : games.filter(match => match.round === "Vòng 1").map(match => match.sides);
    const expected = slots.flatMap(group => group.entries
      .filter(entry => format === "cup" || entry.positions.length === 2)
      .map(entry => entry.positions.map(index => t.order[index])));
    assert.deepEqual(actual, expected);
  }
}
assert.throws(() => manualScheduleOrder(["", "1"], 2));
assert.throws(() => manualScheduleOrder(["1", "1"], 2));
assert.throws(() => manualScheduleOrder(["0", "2"], 2));
assert.throws(() => manualScheduleOrder(["0"], 2));
const named = setup(4);
const priorDraw = structuredClone(named.draw);
assert.equal(tournamentStats(named).length, named.teams.flatMap(team => team.players).length);
const priorOrder = [...named.order];
const priorGames = schedule(named).games;
assert.throws(() => renameTournamentTeams({ ...named, confirmed: false }, ["A", "B", "C", "D"]));
assert.throws(() => renameTournamentTeams(named, [" A", "a ", "C", "D"]));
renameTournamentTeams(named, [" Sao Đỏ ", "Biển Xanh", "Đội C", "Đội D"]);
assert.equal(named.teams[0].name, "Sao Đỏ");
assert.deepEqual(named.order, priorOrder);
assert.deepEqual(named.draw, priorDraw);
assert.deepEqual(schedule(named).games, priorGames);
const originalReplay = cupSnapshot(named);
const openingGame = priorGames[0];
record(named, openingGame.id, blank(named, openingGame));
const savedResults = structuredClone(named.results);
function settings(color: string, captain: string) {
  const form = new FormData();
  named.teams.forEach((s,i) => {
    form.append("teamName", s.name);
    form.append("captain", i === 0 ? captain : "");
    form.append("teamColor", color);
  });
  return form;
}
const firstKeeper = named.teams[0].players.find(p => p.keeper)!;
assert.throws(() => configureTeams(named, settings("#fff", firstKeeper.id)), /Màu áo/);
assert.throws(() => configureTeams(named, settings("#FFDDEE", named.teams[1].players[0].id)), /Đội trưởng/);
named.teams[0].logo = { key: "test", width: 32, height: 24 };
configureTeams(named, settings("#ffffff", firstKeeper.id));
assert.equal(named.teams[0].logo?.key, "test");
assert.equal(named.draw[0].logo, undefined);
assert.ok(!JSON.stringify(cupSnapshot(named)).includes('"logo"'));
assert.equal(named.teams[0].captainId, firstKeeper.id);
assert(named.teams.every(s => s.color === "#FFFFFF"));
assert.deepEqual(cupSnapshot(named), originalReplay);
assert.deepEqual(named.results, savedResults);
assert.deepEqual(named.order, priorOrder);
for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 16, 19, 32]) {
  const t = setup(n);
  const expected = n - 1 + Number(n >= 4);
  assert.equal(schedule(t).games.length, expected);
  for (let i = 0; i < expected; i++) {
    const m = schedule(t).games.find((g) => !g.result)!;
    assert(m.sides.every((s) => s >= 0));
    record(t, m.id, blank(t, m));
  }
  assert(schedule(t).complete && schedule(t).champion >= 0);
}
for (const n of [4, 5, 6, 7, 8]) {
  for (const format of ["league", "groups"] as const) {
    const t = setup(n, format, 7, 2);
    const { games, tables } = schedule(t);
    const groupGames = games.filter((g) => g.group);
    assert.equal(
      groupGames.length,
      tables.reduce((s, table) => s + table.rows.length * (table.rows.length - 1), 0),
    );
    assert.equal(new Set(groupGames.map((g) => g.sides.join("-"))).size, groupGames.length);
    for (const m of groupGames) record(t, m.id, blank(t, m));
    if (format === "groups") {
      const [a, b, third, final] = schedule(t).games.slice(-4);
      assert.equal(new Set([...a.sides, ...b.sides]).size, 4);
      assert(a.sides.every((i) => i >= 0));
      record(t, a.id, blank(t, a));
      record(t, b.id, blank(t, b));
      for (const id of [third.id, final.id]) {
        const m = schedule(t).games.find((g) => g.id === id)!;
        record(t, m.id, blank(t, m));
      }
      assert.throws(() => undo(t, groupGames[0].id));
    }
    assert(schedule(t).complete);
  }
}
const t = setup(4, "cup", 11);
assert.throws(() => drawTeams(t.roster.slice(1), t.rules, Math.random), /GK/);
assert.throws(() => drawTeams(t.roster.slice(0, 43), t.rules, Math.random), /đủ/);
const [semi, other] = schedule(t).games;
const r = blank(t, semi);
assert.throws(() => record(t, semi.id, { ...r, pens: null }));
assert.throws(() => record(t, semi.id, { ...r, pens: [1, 1] }));
const [a, b] = t.teams;
const scorer = a.players[1].id;
r.goals = [
  { side: 0, scorer, assist: a.players[2].id, own: false },
  { side: 1, scorer, assist: null, own: true },
];
assert.throws(() => record(t, semi.id, r));
r.score = [1, 1];
r.cards = [
  { player: r.keepers[0], kind: "second" },
  { player: b.players[2].id, kind: "red" },
];
assert.throws(() => record(t, semi.id, { ...r, goals: [{ ...r.goals[0], assist: scorer }, r.goals[1]] }));
record(t, semi.id, r);
const cupStats = tournamentStats(t);
assert.equal(cupStats.reduce((sum, p) => sum + p.goals + p.own, 0), 2);
assert.equal(cupStats.find(p => p.id === r.keepers[0])?.yellow, 2);
assert.equal(cupStats.filter(p => p.red).length, 2);
assert.throws(() => record(t, semi.id, r));
record(t, other.id, blank(t, other));
const games = schedule(t).games;
const third = games.at(-2)!,
  final = games.at(-1)!;
assert(eligibility(t, games, third).banned.has(b.players[2].id));
assert(eligibility(t, games, final).banned.has(r.keepers[0]));
const noBan = { ...t, rules: { ...t.rules, suspendNext: false } };
for (const match of [third, final]) {
  assert.equal(eligibility(noBan, games, match).banned.size, 0);
  assert.equal(eligibility(noBan, games, match).shortTeams.length, 0);
}
const last = blank(t, final);
assert.throws(() => record(t, final.id, last), /GK/);
last.keepers[0] = scorer;
record(t, final.id, last);
assert.throws(() => undo(t, semi.id));
undo(t, final.id);
undo(t, semi.id);
assert.equal(tournamentStats(t).some(p => p.goals || p.own || p.red), false);
assert.equal(schedule(t).champion, -1);
assert.equal(fine("second", t.rules), 50000);
assert.equal(fine("both", t.rules), 70000);
assert.equal(fine("second", { ...t.rules, yellow: 10000, red: 65000 }), 65000);
assert.equal(fine("both", { ...t.rules, yellow: 10000, red: 65000 }), 75000);
const sample = [
  [0, 1, 1, 0],
  [1, 2, 8, 0],
  [0, 2, 0, 1],
  [1, 3, 1, 0],
  [0, 3, 1, 0],
  [2, 3, 0, 1],
];
const rows = standings(
  t.order,
  sample.map(([x, y, g, h]) => ({
    ...semi,
    sides: [x, y],
    result: { ...r, score: [g, h], cards: [], pens: null },
  })),
  t.teams,
);
assert.equal(rows[0].id, 0);
assert(rows[1].gd > rows[0].gd);
const league = setup(5, "league");
const suspended = league.teams[1].players[0].id;
let played = 0;
for (const m of schedule(league).games) {
  const next = blank(league, m);
  const side = m.sides.indexOf(1);
  if (side >= 0) {
    const allowed = eligibility(league, schedule(league).games, m);
    assert.equal(allowed.banned.has(suspended), played === 1);
    if (played === 0) next.cards.push({ player: suspended, kind: "red" });
    if (played === 1) next.keepers[side] = league.teams[1].players[1].id;
    played++;
  }
  record(league, m.id, next);
}
assert.equal(played, 4);
const noThird = setup(4);
noThird.rules.third = false;
assert.equal(schedule(noThird).games.length, 3);
const transfers = setup(4);
const sampleTeam = { name: "Seed", players: (["TIER_7","TIER_2","TIER_1","TIER_2","TIER_3","TIER_4"] as const).map((tier, i) => ({
  id: String(i), name: String(i), tier, keeper: i === 0, avatar: null,
})) };
assert.deepEqual(playersByTier(sampleTeam.players).map(p => p.id), ["0","2","1","3","4","5"]);
assert.deepEqual(playersByTier(sampleTeam.players, "5").map(p => p.id), ["5","0","2","1","3","4"]);
assert.deepEqual(playersByTier(sampleTeam.players, "0").map(p => p.id), ["0","2","1","3","4","5"]);
assert.equal(averageTournamentTeamSeed(sampleTeam), (7 + 6 + 6 + 5 + 4 + 0.8) / 5.8);
assert.equal(averageTournamentTeamSeed({ ...sampleTeam, players: [] }), 0);
assert.equal(sampleTeam.players[0].id, "0");
// A low-Tier reserve reduces the average of the team receiving them. With equal
// outfield starters, putting them with the stronger GK should narrow the gap.
const reserveCase = [
  { ...sampleTeam.players[0], id: "strong-gk", tier: "TIER_1" as const },
  { ...sampleTeam.players[0], id: "weak-gk", tier: "TIER_7" as const },
  ...Array.from({ length: 8 }, (_, i) => ({ ...sampleTeam.players[5], id: "field-" + i })),
  { ...sampleTeam.players[5], id: "reserve", tier: "TIER_7" as const },
];
let rngState = 42;
const reserveDraw = drawTeams(reserveCase, { ...transfers.rules, count: 2 }, () => {
  rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
  return rngState / 2 ** 32;
});
const stronger = reserveDraw.find(team => team.players.some(p => p.id === "strong-gk"))!;
assert(stronger.players.some(p => p.id === "reserve"));
assert.deepEqual(reserveDraw.map(team => team.players.length).sort(), [5, 6]);
const originalDraw = structuredClone(transfers.draw);
const originalFixtures = schedule(transfers).games.map(game => game.sides);
const newPlayer = { ...transfers.roster[0], id: randomUUID() };
const oldKeeper = transfers.teams[0].players.find(p => p.keeper)!;
transfers.teams[0].captainId = oldKeeper.id;
changeTeamPlayer(transfers, 0, newPlayer, oldKeeper.id);
assert.equal(transfers.teams[0].captainId, null);
assert(!transfers.roster.some(p => p.id === oldKeeper.id));
assert(transfers.teams[0].players.some(p => p.id === newPlayer.id && p.keeper));
const stored = structuredClone(transfers);
const view = withTournamentIdentities(transfers, new Map([
  [oldKeeper.id, { name: "GK cũ đổi tên", avatar: 123 }],
  [newPlayer.id, { name: "GK mới đổi tên", avatar: null }],
]));
const replay = cupSnapshot(view).teams[0].members.find(p => p.memberId === oldKeeper.id)!;
assert.equal(replay.name, "GK cũ đổi tên");
assert.equal(replay.avatarVersion, 123);
assert.equal(replay.assignedAsGoalkeeper, true);
assert.equal(replay.seedTier, oldKeeper.tier);
assert.equal(view.roster.find(p => p.id === newPlayer.id)?.name, "GK mới đổi tên");
assert.equal(view.teams[0].players.find(p => p.id === newPlayer.id)?.avatar, null);
assert.equal(tournamentStats(view).find(p => p.id === newPlayer.id)?.name, "GK mới đổi tên");
assert.deepEqual(view.teams[1], transfers.teams[1]);
assert.deepEqual(transfers, stored);
assert.throws(() => changeTeamPlayer(transfers, 1, newPlayer));
const addition = { ...newPlayer, id: randomUUID() };
changeTeamPlayer(transfers, 1, addition);
assert(transfers.teams[1].players.some(p => p.id === addition.id && !p.keeper));
assert.deepEqual(transfers.draw, originalDraw);
assert.deepEqual(schedule(transfers).games.map(game => game.sides), originalFixtures);
const playedGame = schedule(transfers).games[0];
record(transfers, playedGame.id, blank(transfers, playedGame));
assert.throws(() => changeTeamPlayer(transfers, 0, { ...newPlayer, id: randomUUID() }), /đã có kết quả/);
assert.throws(() => changeTeamPlayer(transfers, 2, { ...newPlayer, id: randomUUID() }, oldKeeper.id), /không thuộc đội/);
async function testTeamLogos() {
  const empty = await sharp({ create: { width: 1024, height: 988, channels: 4, background: "#00000000" } }).png().toBuffer();
  const mark = await sharp({ create: { width: 128, height: 128, channels: 4, background: "#ff5500" } }).png().toBuffer();
  const png = await sharp(empty).composite([{ input: mark }]).png().toBuffer();
  const file = new File([new Uint8Array(png)], "logo.png", { type: "image/png" });
  assert.equal(await optimizeTeamLogo(file), file);
  const result = await encodeTournamentImage(png, "logo");
  assert.deepEqual([result.info.format, result.info.width, result.info.height], ["webp", 512, 494]);
  const alpha = await sharp(result.data).extractChannel("alpha").raw().toBuffer();
  assert.equal(alpha[0], 0);
  assert.equal(alpha[247 * 512 + 256], 255);
  await assert.rejects(encodeTournamentImage(empty, "logo"), /hoàn toàn trong suốt/);
  await assert.rejects(encodeTournamentImage(await sharp(empty).webp().toBuffer(), "logo"), /hoàn toàn trong suốt/);
  assert.equal((await encodeTournamentImage(await sharp(mark).jpeg().toBuffer(), "logo")).info.width, 128);
  assert.equal((await encodeTournamentImage(png, "banner")).info.width, 1024);
}

testTeamLogos().then(() => console.log("Tournament tests passed.")).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
