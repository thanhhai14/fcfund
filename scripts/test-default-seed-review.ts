import assert from "node:assert/strict";
import { compareDefaultSeedRows, defaultSeedPendingChanges, initialDefaultSeed, type DefaultSeedReviewRow } from "../src/lib/default-seed-review";

const revision = "2026-12-06T10:00:00.000Z";
const suggested: DefaultSeedReviewRow = { id: "a", name: "Người A", tier: null, suggestedTier: "TIER_3", updatedAt: null };
const saved: DefaultSeedReviewRow = { id: "b", name: "Người B", tier: "TIER_1", suggestedTier: null, updatedAt: revision };
const blank: DefaultSeedReviewRow = { id: "c", name: "Người C", tier: null, suggestedTier: "TIER_2", updatedAt: revision };
assert.deepEqual([blank, suggested, saved].sort(compareDefaultSeedRows).map((row) => row.id), ["b", "a", "c"]);
assert.equal(initialDefaultSeed(blank), null);
assert.deepEqual(defaultSeedPendingChanges([saved, suggested, blank], {}), [{ memberId: "a", tier: "TIER_3", revision: null }]);
assert.deepEqual(defaultSeedPendingChanges([saved, suggested], {
  a: { tier: null, revision: null },
  b: { tier: "TIER_7", revision },
}), [{ memberId: "b", tier: "TIER_7", revision }, { memberId: "a", tier: null, revision: null }]);
assert.deepEqual(defaultSeedPendingChanges([saved], { b: { tier: "TIER_7", revision: null } }), []);
console.log("Seed mặc định: sắp xếp Tier, duyệt/bỏ gợi ý và thay đổi cũ đã đạt.");
