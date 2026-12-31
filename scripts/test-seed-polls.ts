import { previewResults, resultDisplay } from "../src/lib/seed-poll-preview";
import assert from "node:assert/strict";
import { roundedTier, scoreSeed } from "../src/lib/seed-poll-score";
import { ballotInput, ballotIssue } from "../src/lib/seed-poll-ballot";
import { seedVoteLink } from "../src/lib/seed-vote-link";
import { randomUUID } from "node:crypto";

const pollId=randomUUID(), a=randomUUID(), b=randomUUID();
const input={pollId,revision:0,submit:true,choices:{[a]:1,[b]:0}};
assert.ok(seedVoteLink("/seed-vote/"+pollId));
assert.ok(!seedVoteLink("//evil.example/seed-vote/"+pollId));
assert.ok(!seedVoteLink("/seed-vote/"+pollId+"?next=/other"));
assert.ok(ballotInput.safeParse(input).success);
assert.ok(!ballotInput.safeParse({...input,choices:{[a]:8}}).success);
assert.ok(!ballotInput.safeParse({...input,choices:{[a]:2.5}}).success);
assert.equal(ballotIssue(input,[a,b]),null);
assert.ok(ballotIssue(input,[a]));
assert.ok(ballotIssue(input,[a,b,randomUUID()]));
assert.equal(ballotIssue({...input,submit:false},[a,b,randomUUID()]),null);
assert.ok(ballotIssue(input,[a,b],{revision:1,submittedAt:null}));
assert.ok(ballotIssue(input,[a,b],{revision:0,submittedAt:new Date()}));

for (const [sum, count, result] of [[254,100,2],[51,20,2],[256,100,3],[2551,1000,3],[70,10,7],[10,10,1]]) {
  assert.equal(roundedTier(sum,count), result);
}
function test(numbers: number[]) {
  const votes = numbers.map((tier, i) => ({ voterId: String(i), tier }));
  return scoreSeed("me", [...votes, { voterId:"me",tier:7 }, { voterId:"unknown",tier:0 }]);
}
const core = [1,1,2,2,2,2,2,2,3,3];
assert.equal(test(core).count,10);
assert.equal(test(core).tier,2);
assert.equal(test([]).tier,null);
assert.equal(test(core.slice(1)).tier,null);
assert.equal(test([...core.slice(1),7]).tier,null);
assert.deepEqual(test([...core,7]).flagged,["10"]);
assert.deepEqual(test([...core.map(n => 8-n),1]).flagged,["10"]);
assert.equal(test([...core,7]).tier,2);
assert.equal(test([...core,7]).count,10);
assert.deepEqual(test([1,1,1,1,1,7,7,7,7,7]).flagged,[]);
assert.deepEqual(test([1,1,2,2,2,2,3,3,7,7]).flagged,["8","9"]);
assert.deepEqual(test([1,1,2,2,2,2,3,7,7,7]).flagged,[]);
assert.deepEqual(test([...core,4]).flagged,[]);
console.log("Seed polls: rounding, quorum, self, unknown, symmetric outliers and split groups passed.");
const players = [{id:"p",active:true,previous:"TIER_3"},{id:"q",active:true,previous:null}];
const ratings = [...core,7].map((tier,i)=>({tier,target:"p",voter:String(i)}));
for (const n of [0,1,7,9,10,11]) {
  const data=previewResults(players,ratings.slice(0,n));
  const p=data.get("p")!;
  assert.equal(resultDisplay(data.get("q")!,true).tier,null);
  assert.equal(resultDisplay(p,true).tier,roundedTier(p.sum,p.count));
  assert.equal(resultDisplay(p,false).tier,n<10?null:2);
  assert.equal(resultDisplay(p,true).status,n<10?"Thiếu phiếu":"Tăng");
}
assert.equal(previewResults(players,ratings).get("p")!.flagged.length,1);
console.log("Preview: no votes, provisional Tier, cutoff, outliers and final tiers passed.");
