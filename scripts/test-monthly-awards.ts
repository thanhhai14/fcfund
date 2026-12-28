import assert from "node:assert/strict";
import { monthlyAwards, awardPeriod, awardPlaces } from "../src/lib/monthly-awards";
import { calculateAdjustedFormScore } from "../src/lib/form-score";

const games = (id: string, sequence: string) => Array.from(sequence, value => ({
  id, name: id, avatar: null,
  result: value === "-" ? "UNRANKED" as const : value === "W" ? "WIN" as const : "LOSS" as const,
  score: value === "W" ? 10000 : 0, placement: value === "W" ? 1 : 2,
}));
const board = monthlyAwards([...games("a","WWLW"), ...games("b","LWWW"), ...games("c","WW"),
  ...games("d","LW"), ...games("e","-")]);
assert.equal(board.count, 4);
assert.deepEqual(board.first.map(p => p.rank), [1,1,3,4]);
assert.deepEqual(board.played.map(p => p.rank), [1,1,3,3]);
assert.deepEqual(board.best.map(p => p.value), [3,2,2,1]);
assert.deepEqual(board.form.map(p => p.id), ["a","b"]);
assert.equal(monthlyAwards(games("a","LLLLLLLLLLW")).form[0].value,
  calculateAdjustedFormScore([...Array(10).fill(0),10000]).formScore / 100);
assert.equal(monthlyAwards(games("a","LL")).first.length, 0);
assert.equal(monthlyAwards([]).count, 0);
const mark = { id:"z", name:"Z", avatar:null, typeId:"a", icon:"medal", color:"#654321", quantity:2 };
const manual = monthlyAwards([], [mark, mark, {...mark,typeId:"b",quantity:1}]);
assert.equal(manual.contribution[0].value, 5);
assert.deepEqual(manual.contribution[0].marks.map(m=>m.quantity), [4,1]);
assert.equal(manual.played.length, 0);
const list = monthlyAwards(Array.from({length:13}, (_,i) => games(String(i),"W".repeat(i===10 || i===11 ? 4 : 13-i))).flat()).first;
assert.equal(awardPlaces(list,"11").top.length,12);
assert.equal(awardPlaces(list,"11").showOwn,false);
assert.equal(awardPlaces(list,"12").own?.rank,13);
assert.equal(awardPlaces(list,"12").showOwn,true);
assert.equal(awardPlaces(list).showOwn,false);
assert.equal(awardPlaces([],"new").showOwn,true);
const today = "2026-12-28";
assert.equal(awardPeriod({},today).start,"2026-12-01");
assert.equal(awardPeriod({period:"year",year:"2026"},today).end,today);
assert.equal(awardPeriod({month:"2024-02"},today).end,"2024-02-29");
assert.equal(awardPeriod({period:"range",from:"2026-12",to:"2025-11"},today).start,"2025-11-01");
console.log("Awards: periods, streaks, full form, penalties, ties and personal rank passed.");
