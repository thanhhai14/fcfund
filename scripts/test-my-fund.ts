import assert from "node:assert/strict";
import { fundPeriod, personalPeriod } from "../src/lib/my-fund";
import { parsePositiveVnd } from "../src/lib/positive-vnd";

assert.deepEqual(fundPeriod("2027-01-04"), { start: "2026-12", end: "2027-01" });
assert.deepEqual(fundPeriod("2027-01-04", "2026-12", "2026-11"), { start: "2026-11", end: "2026-12" });
const row = { memberId: "a", chargeTypeId: "fee", quantity: 1, name: "Phí", reportNextMonthSnapshot: false };
const charges = [
  { ...row, id: "old", chargeDate: "2026-11-01", totalAmount: 100000 },
  { ...row, id: "later", chargeDate: "2026-12-25", totalAmount: 50000, reportNextMonthSnapshot: true },
  { ...row, id: "now", chargeDate: "2027-01-01", totalAmount: 200000 },
  { ...row, id: "next", chargeDate: "2027-01-20", totalAmount: 10000, reportNextMonthSnapshot: true },
];
const payments = [
  { id: "1", source: "MANUAL", amount: 40000, date: "2026-12-11" },
  { id: "2", source: "ACB_IOS", amount: 60000, date: "2027-01-02" },
  { id: "3", source: "MANUAL", amount: 300000, date: "2027-02-12" },
];
const month = (m: string) => personalPeriod("a", m, m, charges, payments);
const jan = month("2027-01");
assert.equal(jan.opening?.amount, -60000);
assert.equal(jan.charged, 250000);
assert.equal(jan.paid, 60000);
assert.equal(jan.closing, -250000);
assert.deepEqual(jan.history.map(p => p.id), ["2"]);
assert.equal(month("2027-02").closing, 40000);
assert.equal(month("2026-10").closing, 0);
assert.equal(month("2027-03").opening?.amount, 40000);
for (const invalid of ["0", "-1", "1.5", "250001"]) assert.equal(parsePositiveVnd(invalid, 250000), null);
assert.equal(parsePositiveVnd("250.000", 250000), 250000);
assert.equal(parsePositiveVnd("40.000", 250000), 40000);
console.log("Personal fund: range, opening debt/credit, deferred charges, history, amount checks passed.");
