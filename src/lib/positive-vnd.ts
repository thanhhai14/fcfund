export const MAX_TOURNAMENT_FINE = 1_000_000_000;
export const POSITIVE_VND_PATTERN = "(?:[1-9][0-9]*|[1-9][0-9]{0,2}(?:[.][0-9]{3})+)";

const amountPattern = new RegExp(`^${POSITIVE_VND_PATTERN}$`);
const formatter = new Intl.NumberFormat("vi-VN");

export function formatWholeVnd(amount: number) {
  return formatter.format(amount);
}

export function parseMoneyVnd(value: unknown, allowZero = false, max = Number.MAX_SAFE_INTEGER) {
  if (allowZero && value === "0") return 0;
  return parsePositiveVnd(value, max);
}

export function parsePositiveVnd(value: unknown, max: number): number | null {
  if (typeof value !== "string" || !amountPattern.test(value)) return null;
  const amount = Number(value.replaceAll(".", ""));
  return Number.isSafeInteger(amount) && amount <= max ? amount : null;
}
