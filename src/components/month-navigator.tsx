import Form from "next/form";
import Link from "next/link";
import { CompactMonthInput } from "./collection-controls";
import { PendingButton } from "./mutation-form";

export function MonthNavigator({ path, month, previous, next, report = false }: {
  path: string; month: string; previous: string; next: string; report?: boolean;
}) {
  const href = path + (report ? "?tab=monthly&month=" : "?month=");
  return <Form action={path} className="month-controls month-navigator">
    {report && <input type="hidden" name="tab" value="monthly" />}
    <Link href={href + previous} aria-label="Tháng trước">‹</Link>
    <CompactMonthInput key={month} name="month" value={month} label={report ? "Chọn tháng báo cáo" : "Chọn tháng vinh danh"} />
    <Link href={href + next} aria-label="Tháng sau">›</Link>
    <PendingButton className="button small report-view-button" pendingLabel="Tải…">Xem</PendingButton>
  </Form>;
}
