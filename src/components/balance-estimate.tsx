import { forecastLimit, forecastSummary } from "@/lib/balance-forecast";
import { formatMoney } from "@/lib/format";

export function EstimateBadge() {
  return <span className="balance-estimate-badge">Dự kiến</span>;
}

export function estimateNote(rows: Parameters<typeof forecastSummary>[0], current: string, to: string) {
  const { period, opening } = forecastSummary(rows);
  const limit = forecastLimit(current);
  const parts = [];
  if (period) parts.push("Trong kỳ có " + formatMoney(period) + " dự kiến, chưa ghi sổ.");
  if (opening) parts.push("Số dư trước kỳ đã trừ " + formatMoney(opening) + " dự kiến.");
  if (to > limit) parts.push("Sau " + limit.slice(5) + "/" + limit.slice(0, 4) + " chỉ tính khoản đã ghi.");
  return parts.join(" ");
}
