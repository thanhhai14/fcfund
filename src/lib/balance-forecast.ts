import { balanceCellColumnId, compareBalanceTypes, getBalanceReportMonth, isBalanceReportMonthInRange } from "./balance-report";

export type BalanceCharge = {
  memberId: string;
  chargeTypeId: string;
  chargeDate: string;
  quantity: number;
  totalAmount: number;
  reportNextMonthSnapshot: boolean;
  assignmentId: string | null;
  periodMonth: string | null;
  estimated?: boolean;
};

// The caller scopes these to active monthly assignments for visible, active members.
type Assignment = {
  id: string;
  memberId: string;
  chargeTypeId: string;
  validFrom: string;
  validUntil: string | null;
  customAmount: number | null;
  defaultAmount: number;
  reportNextMonth: boolean;
};

export function forecastLimit(currentMonth: string) {
  return getBalanceReportMonth(currentMonth + "-01", true);
}

export function forecastCharges(currentMonth: string, toMonth: string, currentComplete: boolean,
  assignments: Assignment[], actual: BalanceCharge[]): BalanceCharge[] {
  const next = forecastLimit(currentMonth);
  const estimates: BalanceCharge[] = [];
  const linked = new Set<string>();
  const manual = new Map<string, number>();
  for (const row of actual) {
    const period = (row.periodMonth ?? row.chargeDate).slice(0, 7);
    if (row.assignmentId) linked.add(row.assignmentId + ":" + period);
    else {
      const key = [row.memberId, row.chargeTypeId, period].join(":");
      manual.set(key, (manual.get(key) ?? 0) + 1);
    }
  }
  for (const month of [currentMonth, next]) {
    if (month > toMonth || (month === currentMonth && currentComplete)) continue;
    const date = month + "-01";
    for (const a of assignments) {
      if (a.validFrom > date || (a.validUntil && a.validUntil < date)) continue;
      if (linked.has(a.id + ":" + month)) continue;
      // An unlinked manual monthly charge substitutes for one assignment, not every assignment.
      const key = [a.memberId, a.chargeTypeId, month].join(":");
      const recorded = manual.get(key) ?? 0;
      if (recorded) {
        manual.set(key, recorded - 1);
        continue;
      }
      const reportMonth = getBalanceReportMonth(date, a.reportNextMonth);
      if (reportMonth > next || reportMonth > toMonth) continue;
      estimates.push({
        memberId: a.memberId, chargeTypeId: a.chargeTypeId, assignmentId: a.id,
        chargeDate: date, periodMonth: date, quantity: 1, totalAmount: a.customAmount ?? a.defaultAmount,
        reportNextMonthSnapshot: a.reportNextMonth, estimated: true,
      });
    }
  }
  return estimates;
}

export function forecastSummary(rows: readonly {
  cells: readonly { estimatedAmount?: number }[];
  openingEstimate?: number;
}[]) {
  let period = 0, opening = 0;
  for (const row of rows) {
    opening += row.openingEstimate ?? 0;
    for (const cell of row.cells) period += cell.estimatedAmount ?? 0;
  }
  return { period, opening };
}

type GroupType = { id: string; name: string; calculation: "MONTHLY" | "OCCURRENCE"; reportNextMonth: boolean };
type Cell = {
  memberId: string; typeId: string; month: string; sourceMonth: string;
  total: number; quantity: number; estimatedAmount: number;
};

export function balanceGrid<T extends GroupType>(charges: BalanceCharge[], types: T[], from: string, to: string, all: boolean) {
  const definitions = new Map(types.map(t => [t.id,t]));
  const months = new Map<string, Map<string, T & { sourceMonth: string; estimated: boolean }>>();
  const byMember = new Map<string, Map<string, Cell>>();
  const opening = new Map<string, number>();
  for (const row of charges) {
    const month = getBalanceReportMonth(row.chargeDate, row.reportNextMonthSnapshot);
    const sourceMonth = row.chargeDate.slice(0,7);
    const { memberId, chargeTypeId: typeId } = row;
    if (!all && !isBalanceReportMonthInRange(month, from, to)) {
      if (month < from && row.estimated) opening.set(memberId,(opening.get(memberId) ?? 0)+row.totalAmount);
      continue;
    }
    const type = definitions.get(typeId);
    if (!type) continue;
    const key = balanceCellColumnId(month,typeId,sourceMonth);
    const columns = months.get(month) ?? new Map();
    if (!columns.has(key)) columns.set(key,{ ...type, sourceMonth, estimated: false });
    if (row.estimated) columns.get(key)!.estimated = true;
    months.set(month,columns);
    const cells = byMember.get(memberId) ?? new Map<string, Cell>();
    const cell = cells.get(key) ?? { memberId, typeId, month, sourceMonth, total:0, quantity:0, estimatedAmount:0 };
    cell.total += row.totalAmount;
    cell.quantity += row.quantity;
    if (row.estimated) cell.estimatedAmount += row.totalAmount;
    cells.set(key,cell);
    byMember.set(memberId,cells);
  }
  const formatter = new Intl.DateTimeFormat("vi-VN", { month:"long", year:"numeric", timeZone:"UTC" });
  const groups = [...months].sort(([a],[b])=>a.localeCompare(b)).map(([month,columns])=>({
    month, label:formatter.format(new Date(month+"-01T00:00:00Z")),
    types:[...columns.values()].sort((a,b)=>compareBalanceTypes(month,a,b)),
  }));
  function memberTotals(id: string) {
    const cells = [...(byMember.get(id)?.values() ?? [])];
    return { cells, charged: cells.reduce((sum,c)=>sum+c.total,0), openingEstimate: opening.get(id) ?? 0 };
  }
  return { groups, memberTotals };
}
