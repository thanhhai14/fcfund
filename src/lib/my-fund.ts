import { getBalanceReportMonth, isBalanceReportMonthInRange } from "./balance-report";
import { calculateOpeningBalances, type PriorPeriodCharge } from "./opening-balance";

export function fundPeriod(today: string, from?: string, to?: string) {
  const current = today.slice(0, 7);
  const previous = new Date(current + "-01T00:00:00Z");
  previous.setUTCMonth(previous.getUTCMonth() - 1);
  const valid = (value?: string) => typeof value === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value);
  const start = valid(from) ? from! : previous.toISOString().slice(0, 7);
  const end = valid(to) ? to! : current;
  return start <= end ? { start, end } : { start: end, end: start };
}

type Charge = PriorPeriodCharge & { id: string; name: string; quantity: number };
type Payment = { amount: number; date: string; source: string; id: string; creator?: string | null };

export function personalPeriod<T extends Charge>(memberId: string, start: string, end: string, charges: T[], payments: Payment[]) {
  const opening = calculateOpeningBalances(start, charges,
    payments.filter(p => p.date.slice(0, 7) < start).map(p => ({ memberId, amount: p.amount })),
    charges.map(c => ({ id: c.chargeTypeId, name: c.name }))).get(memberId);
  const items = charges.flatMap(charge => {
    const month = getBalanceReportMonth(charge.chargeDate, charge.reportNextMonthSnapshot);
    return isBalanceReportMonthInRange(month, start, end) ? [{ ...charge, month }] : [];
  }).sort((a, b) => b.month.localeCompare(a.month) || b.chargeDate.localeCompare(a.chargeDate));
  const history = payments.filter(p => isBalanceReportMonthInRange(p.date.slice(0, 7), start, end));
  const charged = items.reduce((sum, item) => sum + item.totalAmount, 0);
  const paid = history.reduce((sum, payment) => sum + payment.amount, 0);
  return { opening, items, history, charged, paid, closing: (opening?.amount ?? 0) + paid - charged };
}
