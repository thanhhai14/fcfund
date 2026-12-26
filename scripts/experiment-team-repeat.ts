import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { balanceCost, generateBalancedTeams, USE_POSITION_STRENGTH_AND_FORM, type BalanceParticipant } from "../src/lib/team-balancer";
import { isActiveSeedTier, SEED_WEIGHT } from "../src/lib/seed-tier";

const [outputDir, previousDate = "2026-12-01", targetDate = "2026-12-04"] = process.argv.slice(2);
const trio = ["Vương Nguyễn", "Võ Thọ", "Tường Nguyễn"];
type Row = {
  id: string; participant_id: string; member_id: string; name: string; team_id: string;
  tier: string; goalkeeper_available: boolean; goalkeeper: boolean;
};
type Option = {
  teams: BalanceParticipant[][]; scores: number[]; gap: number; cost: number; pairs: number; trioTogether: boolean;
};

const csv = (value: string | number | boolean) => '"' + String(value).replaceAll('"', '""') + '"';
const teamKey = (team: BalanceParticipant[]) => team.map((member) => member.participantId).sort().join("|");
const memberLabel = (member: BalanceParticipant) =>
  `${member.name} (T${member.seedTier.slice(-1)}${member.assignedAsGoalkeeper ? ", TM" : ""})`;

async function main() {
  assert.ok(outputDir && process.env.DATABASE_URL, "Cần thư mục đầu ra và DATABASE_URL đã cấu hình.");
  assert.equal(USE_POSITION_STRENGTH_AND_FORM, false, "Kịch bản này chỉ áp dụng bộ cân bằng theo Tier.");
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, connect_timeout: 10 });
  const [previous, current] = await (async () => {
    try {
      return await sql.begin("isolation level repeatable read read only", async (tx) => {
        const settings = await tx`show transaction_read_only`;
        assert.equal(settings[0].transaction_read_only, "on");
        const clubs = await tx`select distinct club_id from members where full_name = any(${trio}::text[])`;
        assert.equal(clubs.length, 1, "Không xác định được đúng một đội bóng.");
        const details = async (date: string) => {
          const versions = await tx`select v.id, m.id as match_id from matches m
            join match_team_versions v on v.match_id=m.id and v.status='CONFIRMED'
            where m.club_id=${clubs[0].club_id} and m.played_on=${date}
              and m.hidden_at is null and m.deleted_at is null`;
          assert.equal(versions.length, 1, "Cần đúng một đội hình chốt cho " + date);
          return tx<Row[]>`select id, participant_id, member_id, display_name_snapshot as name, team_id,
            seed_tier_snapshot as tier, goalkeeper_available_snapshot as goalkeeper_available,
            assigned_as_goalkeeper as goalkeeper
            from match_team_members where version_id=${versions[0].id}
            order by display_name_snapshot, id`;
        };
        return [await details(previousDate), await details(targetDate)] as const;
      });
    } finally { await sql.end(); }
  })();
  assert.equal(current.length, 15, "Thử nghiệm vét cạn hiện dành cho đúng 15 người, 3 đội.");
  assert.equal(new Set(current.map((row) => row.member_id)).size, 15);
  assert.ok(current.every((row) => row.member_id && row.participant_id && isActiveSeedTier(row.tier)));
  const oldTeam = new Map(previous.flatMap((row) => row.member_id ? [[row.member_id, row.team_id] as const] : []));
  const roster = current.map((row): BalanceParticipant => {
    assert.ok(isActiveSeedTier(row.tier));
    return {
      participantId: row.participant_id, memberId: row.member_id, name: row.name, seedTier: row.tier,
      goalkeeperAvailable: row.goalkeeper_available || row.goalkeeper, assignedAsGoalkeeper: false,
      recentMatchCount: 0, recentLossCount: 0, recentLossRate: null, formScore: 5000,
      formConfidence: 0, inferredMatchCount: 0, lowForm: false, desiredPositions: [], playerStrength: null,
    };
  });
  const eligible = roster.filter((row) => row.goalkeeperAvailable);
  assert.ok(eligible.length >= 3, "Kịch bản này yêu cầu đủ ba thủ môn.");
  const countPairs = (team: BalanceParticipant[]) => {
    const counts = new Map<string, number>();
    let pairs = 0;
    for (const row of team) {
      const prev = row.memberId ? oldTeam.get(row.memberId) : undefined;
      if (!prev) continue;
      const seen = counts.get(prev) ?? 0;
      pairs += seen;
      counts.set(prev, seen + 1);
    }
    return pairs;
  };
  function option(teams: BalanceParticipant[][]): Option {
    const scores = teams.map((team) => team.reduce((sum, row) =>
      sum + SEED_WEIGHT[row.seedTier] * (row.assignedAsGoalkeeper ? 1 : 10), 0) / 10);
    return { teams, scores, gap: Math.round((Math.max(...scores) - Math.min(...scores)) * 10) / 10,
      cost: balanceCost(teams), pairs: teams.reduce((sum, team) => sum + countPairs(team), 0),
      trioTogether: teams.some((team) => trio.every((name) => team.some((row) => row.name === name))) };
  }
  const candidates: Option[] = [];
  for (let a = 0; a < eligible.length - 2; a++) for (let b = a + 1; b < eligible.length - 1; b++) {
    for (let c = b + 1; c < eligible.length; c++) {
      const keepers = [eligible[a], eligible[b], eligible[c]];
      const teams: BalanceParticipant[][] = keepers.map((keeper) => [{ ...keeper, assignedAsGoalkeeper: true }]);
      const outfield = roster.filter((person) => !keepers.includes(person));
      const topTier = [0, 0, 0];
      const maxTopTier = Math.ceil(outfield.filter((person) => person.seedTier === "TIER_1").length / 3);
      const distribute = (index: number) => {
        if (index === outfield.length) {
          if (Math.max(...topTier) - Math.min(...topTier) <= 1) candidates.push(option(teams.map((team) => [...team])));
          return;
        }
        const player = outfield[index];
        for (let i = 0; i < teams.length; i++) {
          const top = Number(player.seedTier === "TIER_1");
          if (teams[i].length === 5 || (top && topTier[i] === maxTopTier)) continue;
          teams[i].push(player);
          topTier[i] += top;
          distribute(index + 1);
          topTier[i] -= top;
          teams[i].pop();
        }
      };
      distribute(0);
    }
  }
  assert.ok(candidates.length);
  const bestGap = candidates.reduce((min, item) => Math.min(min, item.gap), Infinity);
  const gapQualified = candidates.filter((item) => item.gap <= Math.max(1, bestGap + 0.1) + 1e-9);
  const bestCost = gapQualified.reduce((min, item) => Math.min(min, item.cost), Infinity);
  const nearBalance = (item: Option) => item.gap <= Math.max(1, bestGap + 0.1) + 1e-9 && item.cost <= bestCost + 2_000_000 + 1e-6;
  const qualified = gapQualified.filter(nearBalance);
  const minPairs = qualified.reduce((min, item) => Math.min(min, item.pairs), Infinity);
  candidates.sort((a, b) => Number(nearBalance(b)) - Number(nearBalance(a))
    || a.pairs - b.pairs || a.gap - b.gap || a.cost - b.cost);
  const headers = ["STT", "Cân Seed tương đương", "Cặp trùng trận trước", "Cả ba chung đội", "Chênh Seed",
    "Chi phí cân bằng", "Seed A", "Seed B", "Seed C", "Đội A", "Đội B", "Đội C"];
  const lines = candidates.map((item, index) => [index + 1, nearBalance(item), item.pairs, item.trioTogether, item.gap,
    Math.round(item.cost * 100) / 100, ...item.scores, ...item.teams.map((team) => team.map(memberLabel).join("; "))].map(csv).join(","));
  const baseline = option([...Map.groupBy(current, (row) => row.team_id).values()].map((team) =>
    team.map((row) => ({ ...roster.find((player) => player.memberId === row.member_id)!, assignedAsGoalkeeper: row.goalkeeper }))));
  const counts: Record<string, number> = {};
  qualified.forEach((item) => { counts[item.pairs] = (counts[item.pairs] ?? 0) + 1; });
  const top = candidates.slice(0, 12).map((item, index) => ({ index: index + 1, pairs: item.pairs,
    gap: item.gap, score: item.scores, trioTogether: item.trioTogether, teams: item.teams.map((team) => team.map(memberLabel)) }));
  const best = qualified.filter((item) => item.pairs === minPairs);
  assert.equal(new Set(best.map((item) => item.teams.map(teamKey).sort().join(";") + "/" +
    item.teams.map((team) => team[0].participantId).sort().join("|"))).size, best.length);
  const runs = Array.from({ length: 30 }, (_, index) => generateBalancedTeams(roster, 3, `history-${index}`, oldTeam));
  const observed = {
    runs: runs.length,
    different: new Set(runs.map((run) => run.teams.map((team) => teamKey(team.members)).sort().join(";"))).size,
    minPairs: Math.min(...runs.map((run) => run.repeatedPairs)),
    maxPairs: Math.max(...runs.map((run) => run.repeatedPairs)),
    maxGap: Math.max(...runs.map((run) => Math.round(10 * (Math.max(...run.teams.map((team) => team.lineupSkillScore))
      - Math.min(...run.teams.map((team) => team.lineupSkillScore)))) / 10)),
    trioTogether: runs.filter((run) => run.teams.some((team) => trio.every((name) => team.members.some((row) => row.name === name)))).length,
  };
  const summary = { previousDate, targetDate, previousCount: previous.length, currentCount: current.length, observed,
    returning: roster.filter((row) => row.memberId && oldTeam.has(row.memberId)).length,
    eligible: eligible.map(memberLabel), all: candidates.length, qualified: qualified.length, bestGap, minPairs, counts,
    bestCount: best.length, bestTrioTogether: best.filter((item) => item.trioTogether).length,
    bestTrioAllSeparate: best.filter((item) => item.teams.every((team) => team.filter((row) => trio.includes(row.name)).length <= 1)).length,
    baseline: { pairs: baseline.pairs, gap: baseline.gap, score: baseline.scores, trioTogether: baseline.trioTogether }, top };
  const csvText = (rows: string[]) => "\uFEFF" + [headers.map(csv).join(","), ...rows].join("\r\n") + "\r\n";
  writeFileSync(join(outputDir, "tat-ca-phuong-an.csv"), csvText(lines));
  writeFileSync(join(outputDir, "phuong-an-can-seed.csv"), csvText(lines.slice(0, qualified.length)));
  writeFileSync(join(outputDir, "phuong-an-it-trung-nhat.csv"), csvText(lines.slice(0, best.length)));
  writeFileSync(join(outputDir, "tong-hop.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ...summary, top: top.slice(0, 3), outputDir }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof assert.AssertionError ? error.message : "Không hoàn tất thử nghiệm: " + (error.code ?? error.name));
  process.exitCode = 1;
});
