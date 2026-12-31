import assert from "node:assert/strict";
import { balanceCellColumnId, filterBalanceRow, summarizeBalancePeriodPayments } from "../src/lib/balance-report";

const rows = [
  { charged: 200_000, paid: 50_000, openingBalance: { amount: -100_000 } },
  { charged: 0, paid: 0, openingBalance: { amount: -80_000 } },
  { charged: 150_000, paid: 0, openingBalance: { amount: 300_000 } },
  { charged: 100_000, paid: 500_000, openingBalance: null },
].map(({ charged, paid, openingBalance }) => filterBalanceRow({
  paid, openingBalance,
  cells: [{ month: "2027-01", sourceMonth: "2027-01", typeId: "fee", total: charged }],
}, new Set()));

assert.deepEqual(rows.map(row => row.balance), [-250_000, -80_000, 150_000, 400_000]);
assert.deepEqual(summarizeBalancePeriodPayments(rows), { paid: 550_000, remaining: 330_000 });
assert.equal(summarizeBalancePeriodPayments([rows[2]]).remaining, 0);
assert.deepEqual(summarizeBalancePeriodPayments([rows[3]]), { paid: 500_000, remaining: 0 });
assert.deepEqual(summarizeBalancePeriodPayments([]), { paid: 0, remaining: 0 });
console.log("Balance image summary: per-member shortages, opening balances, and empty list checks passed.");

const previous = { month: "2026-12", sourceMonth: "2026-11", typeId: "fee", total: 50_000 };
const current = { ...previous, sourceMonth: "2026-12", total: 200_000 };
const original = { cells: [previous, current], paid: 125_000, openingBalance: { amount: -30_000 } };
const exclude = new Set([balanceCellColumnId(previous.month, previous.typeId, previous.sourceMonth)]);
const filtered = filterBalanceRow(original, exclude);
assert.deepEqual(filtered.cells, [current]);
assert.equal(filtered.charged, 200_000);
assert.equal(filtered.balance, -105_000);
assert.equal(summarizeBalancePeriodPayments([filtered]).remaining, 105_000);
assert.equal(filterBalanceRow(original, new Set(["charged", "paid", "outside"])).balance, -155_000);
exclude.add(balanceCellColumnId(current.month, current.typeId, current.sourceMonth));
assert.equal(filterBalanceRow(original, exclude).balance, 95_000);
assert.equal(original.cells.length, 2);
console.log("Balance scope: month snapshots, display columns, no types, opening and payments passed.");
