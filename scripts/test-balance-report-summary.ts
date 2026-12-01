import assert from "node:assert/strict";
import { summarizeBalancePeriodPayments } from "../src/lib/balance-report";

const rows = [
  { charged: 200_000, paid: 50_000, openingBalance: { amount: -100_000 } },
  { charged: 0, paid: 0, openingBalance: { amount: -80_000 } },
  { charged: 150_000, paid: 0, openingBalance: { amount: 300_000 } },
  { charged: 100_000, paid: 500_000, openingBalance: null },
];

// The 400k overpayment doesn't cancel the two 150k deficits. Neither old debt nor old credit is included.
assert.deepEqual(summarizeBalancePeriodPayments(rows), { paid: 550_000, remaining: 300_000 });
assert.deepEqual(summarizeBalancePeriodPayments([rows[3]]), { paid: 500_000, remaining: 0 });
assert.deepEqual(summarizeBalancePeriodPayments([]), { paid: 0, remaining: 0 });
console.log("Balance image summary: per-member shortages, opening balances, and empty list checks passed.");
