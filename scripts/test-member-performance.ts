import assert from "node:assert/strict";
import { pairRankings, performanceSummary, type RankedPlayer } from "../src/lib/member-performance";
import { calculateAdjustedFormScore } from "../src/lib/form-score";

const roster: RankedPlayer[] = [];
for (const [i, placement] of [1, 2, 3, 1].entries()) {
  function add(memberId: string, teamId: string, place: number) {
    roster.push({ matchId: String(i), teamId, memberId, placement: place, name: "Trùng tên", avatar: null });
  }
  add("me", "a", placement);
  add("first", "a", placement);
  if (i < 2) add("short", "a", placement);
  if (i < 3) add("rival", "b", 2);
  else add("rival", "a", 1);
}
const { partners, rivals } = pairRankings("me", roster);
assert.deepEqual(partners.map(r => [r.memberId,r.played,r.won]), [["first",4,2]]);
assert.deepEqual(rivals.map(r => [r.memberId,r.higher,r.equal,r.lower]), [["rival",1,1,1]]);
assert.deepEqual(pairRankings("other", roster), { partners: [], rivals: [] });
const empty = performanceSummary([], "2027-01-10");
assert.equal(empty.score, null);
assert(empty.months.every(m => m.score === null));
const events = Array.from("LWWWLLWLLLW", (r,i) => ({
  matchId: String(i), playedOn: "2026-12-01", createdAt: new Date(2026,11,1,i),
  result: r === "W" ? "WIN" as const : "LOSS" as const, score: r === "W" ? 10000 : 0,
  inferred: i === 10, placement: i === 10 ? null : r === "W" ? 1 : 2, teamCount: 2,
}));
const summary = performanceSummary(events, "2027-01-10");
assert.equal(summary.recent.length,10);
assert.equal(summary.recent[0].matchId,"10");
assert.equal(summary.wins,5);
assert.equal(summary.first,4);
assert.equal(summary.winRun,3);
assert.equal(summary.lossRun,3);
assert.equal(summary.score, Math.round(calculateAdjustedFormScore(events.slice(1).reverse().map(e=>e.score)).formScore/100));
assert.equal(summary.months[4].count,11);
assert.deepEqual(summary.months[5], { month:"2027-01", count:0, score:summary.score });
console.log("Member stats: threshold, ties, membership, recent 10, missing placement, streaks and monthly form passed.");
