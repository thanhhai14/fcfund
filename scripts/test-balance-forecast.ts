import assert from "node:assert/strict";
import { balanceGrid, forecastCharges, forecastLimit, forecastSummary } from "../src/lib/balance-forecast";
import { balanceCellColumnId, filterBalanceRow } from "../src/lib/balance-report";
import { calculateOpeningBalances } from "../src/lib/opening-balance";

const dec = "2026-12", jan = "2027-01";
const assignment = { id: "a", memberId: "m", chargeTypeId: "fee", validFrom: "2026-12-01",
  validUntil: null, defaultAmount: 200000, customAmount: null, reportNextMonth: false };
const types = [
  { id: "fee", name: "Quỹ", calculation: "MONTHLY" as const, reportNextMonth: false },
  { id: "fine", name: "Phạt", calculation: "OCCURRENCE" as const, reportNextMonth: true },
];
assert.equal(forecastLimit(dec), jan);
const estimates = forecastCharges(dec, "2027-03", false, [assignment], []);
assert.deepEqual(estimates.map(r => r.chargeDate), ["2026-12-01", "2027-01-01"]);
assert.equal(forecastCharges(dec, dec, true, [assignment], []).length, 0);
assert.equal(forecastCharges(dec, jan, true, [
  { ...assignment, validUntil: "2026-12-31" },
  { ...assignment, validFrom: "2027-01-02" },
  { ...assignment, reportNextMonth: true },
], []).length, 0);
assert.equal(forecastCharges(dec, jan, true, [{ ...assignment, validUntil: "2027-01-01", customAmount: 90000 }], [])[0].totalAmount, 90000);
const actual = { ...estimates[0], estimated: false };
const manual = { ...actual, assignmentId: null, periodMonth: null, chargeDate: "2026-12-21" };
for (const recorded of [actual, manual]) {
  assert.deepEqual(forecastCharges(dec, jan, false, [assignment], [recorded]), estimates.slice(1));
}
const fine = { ...manual, chargeTypeId: "fine", totalAmount: 50000, reportNextMonthSnapshot: true };
const charges = [actual, fine, estimates[1]];
const grid = balanceGrid(charges, types, jan, jan, false);
assert.deepEqual(grid.groups[0].types.map(t => t.id), ["fine", "fee"]);
const openingBalance = calculateOpeningBalances(jan, charges, [{ memberId: "m", amount: 300000 }], types).get("m");
assert.equal(openingBalance?.amount, 100000);
const row = { ...grid.memberTotals("m"), paid: 0, openingBalance };
assert.equal(filterBalanceRow(row, new Set()).balance, -150000);
assert.equal(forecastSummary([row]).period, 200000);
const hidden = filterBalanceRow(row, new Set([balanceCellColumnId(jan, "fee", jan)]));
assert.equal(hidden.balance, 50000);
assert.equal(forecastSummary([hidden]).period, 0);
assert.equal(balanceGrid(charges, types, dec, jan, false).memberTotals("m").charged, 450000);
assert.equal(balanceGrid([actual, fine], types, dec, jan, true).memberTotals("m").charged, 250000);
assert.equal(balanceGrid(estimates, types, jan, jan, false).memberTotals("m").openingEstimate, 200000);
console.log("Balance forecast OK");
