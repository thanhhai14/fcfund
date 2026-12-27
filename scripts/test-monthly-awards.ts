import assert from "node:assert/strict";
import { monthlyAwards } from "../src/lib/monthly-awards";
import { calculateAdjustedFormScore } from "../src/lib/form-score";

const games = (id: string, sequence: string) => Array.from(sequence, value => ({
  id, name: id, avatar: null,
  result: value === "-" ? "UNRANKED" as const : value === "W" ? "WIN" as const : "LOSS" as const,
  score: value === "W" ? 10000 : 0, placement: value === "W" ? 1 : 2,
}));
const board = monthlyAwards([...games("a","WWLW"), ...games("b","LWWW"), ...games("c","WW"),
  ...games("d","LW"), ...games("e","-")]);
assert.equal(board.count, 4);
assert.deepEqual(board.first.map(p => p.rank), [1,1,3]);
assert.deepEqual(board.played.map(p => p.rank), [1,1,3,3]);
assert.deepEqual(board.best.map(p => p.value), [3,2,2]);
assert.deepEqual(board.form.map(p => p.id), ["a","b"]);
assert.equal(monthlyAwards(games("a","LLLLLLLLLLW")).form[0].value,
  calculateAdjustedFormScore(Array(10).fill(0)).formScore / 100);
assert.equal(monthlyAwards(games("a","LL")).first.length, 0);
assert.equal(monthlyAwards([]).count, 0);
console.log("Monthly awards: ties, cutoff, streaks, sample size, form window and empty month passed.");
