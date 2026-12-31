import "server-only";

import { and, eq, inArray, isNull, lt, lte, or, gte } from "drizzle-orm";
import { db } from "@/db";
import { chargeTypes, memberChargeAssignments as assignments, memberCharges, monthlyJobRuns } from "@/db/schema";
import { forecastCharges, forecastLimit, type BalanceCharge } from "./balance-forecast";

export async function readBalanceCharges(clubId: string, memberIds: string[], currentMonth: string,
  toMonth: string, rangeEnd: string | null, startDate?: string): Promise<BalanceCharge[]> {
  if (!memberIds.length) return [];
  // Read actual charges and job state from the same snapshot, including while the monthly job runs.
  return db.transaction(async tx => {
    const actual = await tx.select({
      memberId: memberCharges.memberId, chargeTypeId: memberCharges.chargeTypeId,
      chargeDate: memberCharges.chargeDate, quantity: memberCharges.quantity, totalAmount: memberCharges.totalAmount,
      reportNextMonthSnapshot: memberCharges.reportNextMonthSnapshot, assignmentId: memberCharges.assignmentId,
      periodMonth: memberCharges.periodMonth,
    }).from(memberCharges).where(and(eq(memberCharges.clubId, clubId), isNull(memberCharges.deletedAt),
      inArray(memberCharges.memberId, memberIds), startDate ? gte(memberCharges.chargeDate, startDate) : undefined,
      rangeEnd ? lt(memberCharges.chargeDate, rangeEnd) : undefined));
    if (!rangeEnd || toMonth < currentMonth) return actual;
    const first = currentMonth + "-01";
    const [job] = await tx.select({ status: monthlyJobRuns.status }).from(monthlyJobRuns)
      .where(eq(monthlyJobRuns.periodMonth, first));
    const completed = job?.status === "COMPLETED";
    if (completed && toMonth === currentMonth) return actual;
    const eligible = await tx.select({
      id: assignments.id, memberId: assignments.memberId, chargeTypeId: assignments.chargeTypeId,
      validFrom: assignments.validFrom, validUntil: assignments.validUntil, customAmount: assignments.customAmount,
      defaultAmount: chargeTypes.defaultAmount, reportNextMonth: chargeTypes.reportNextMonth,
    }).from(assignments).innerJoin(chargeTypes, eq(chargeTypes.id, assignments.chargeTypeId))
      .where(and(eq(chargeTypes.clubId, clubId), eq(chargeTypes.calculation, "MONTHLY"),
        eq(chargeTypes.isActive, true), eq(assignments.isActive, true), inArray(assignments.memberId, memberIds),
        lte(assignments.validFrom, forecastLimit(currentMonth) + "-01"),
        or(isNull(assignments.validUntil), gte(assignments.validUntil, first))))
      .orderBy(assignments.id);
    return [...actual, ...forecastCharges(currentMonth, toMonth, completed, eligible, actual)];
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
