import { and, count, desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db";
import { acbEmailImports, activityLogs, fundTransactions, members, users } from "@/db/schema";
import { ACB_HISTORY_PATH, ACB_IMPORT_STATUSES, ACB_RECONCILIATION_CANCEL_EVENT, acbImportStatusLabel } from "@/lib/acb-import-history";
import { requireUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { can } from "@/lib/permissions";

export const metadata = { title: "Lịch sử nhận tiền" };
const PAGE_SIZE = 30;
const sources = { ACB_IOS: "ACB · iOS", ACB_EMAIL: "ACB · Email" };

export default async function AcbHistoryPage({ searchParams }: {
  searchParams: Promise<{ source?: string; status?: string; page?: string }>;
}) {
  const user = await requireUser();
  if (!(await can(PERMISSIONS.PAYMENTS_MANAGE))) redirect("/dashboard");

  const params = await searchParams;
  const source = typeof params.source === "string" && Object.hasOwn(sources, params.source) ? params.source : "";
  const status = typeof params.status === "string" && Object.hasOwn(ACB_IMPORT_STATUSES, params.status) ? params.status : "";
  const requestedPage = Number(params.page);
  const where = and(eq(acbEmailImports.clubId, user.clubId),
    source ? eq(acbEmailImports.source, source) : undefined, status ? eq(acbEmailImports.status, status) : undefined);
  const [{ total }] = await db.select({ total: count() }).from(acbEmailImports).where(where);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Number.isSafeInteger(requestedPage) ? Math.min(pageCount, Math.max(1, requestedPage)) : 1;
  const rows = await db.select({
    id: acbEmailImports.id, source: acbEmailImports.source, status: acbEmailImports.status, reason: acbEmailImports.reason,
    amount: acbEmailImports.amount, date: acbEmailImports.transactionDate, receivedAt: acbEmailImports.receivedAt,
    memberName: members.fullName, confirmedBy: users.displayName,
    cancelledBy: sql<string | null>`${activityLogs.afterData}->>'actorName'`,
    cancelledAt: activityLogs.createdAt,
  }).from(acbEmailImports)
    .leftJoin(members, and(eq(members.id, acbEmailImports.memberId), eq(members.clubId, user.clubId)))
    .leftJoin(fundTransactions, and(eq(fundTransactions.id, acbEmailImports.transactionId), eq(fundTransactions.clubId, user.clubId)))
    .leftJoin(users, and(eq(users.id, fundTransactions.createdBy), eq(users.clubId, user.clubId)))
    .leftJoin(activityLogs, and(eq(activityLogs.entityType, ACB_RECONCILIATION_CANCEL_EVENT),
      eq(activityLogs.entityId, acbEmailImports.id), eq(activityLogs.clubId, user.clubId)))
    .where(where).orderBy(desc(acbEmailImports.receivedAt), desc(acbEmailImports.id))
    .limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE);

  function pageLink(target: number) {
    const query = new URLSearchParams({ page: String(target) });
    if (source) query.set("source", source);
    if (status) query.set("status", status);
    return ACB_HISTORY_PATH + "?" + query.toString();
  }

  return <>
    <PageHeader eyebrow="Thu & chi" title="Lịch sử nhận tiền"
      description="Tra cứu toàn bộ lượt xử lý từ thông báo và email ngân hàng. Chỉ các khoản đã ghi nhận mới được tính vào sổ quỹ."
      action={<Link href="/transactions/reconciliation" className="button secondary">Về Chờ đối chiếu</Link>} />
    <section className="panel reconciliation-panel" aria-label="Lịch sử xử lý giao dịch ngân hàng">
      <form action={ACB_HISTORY_PATH} method="get" className="acb-history-controls">
        <label>Nguồn<select name="source" defaultValue={source}><option value="">Mọi nguồn</option>
          {Object.entries(sources).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Trạng thái<select name="status" defaultValue={status}><option value="">Mọi trạng thái</option>
          {Object.entries(ACB_IMPORT_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button type="submit" className="button primary">Lọc</button>
      </form>
      {rows.length ? <table className="data-table reconciliation-table">
        <thead><tr><th scope="col">Thời điểm nhận</th><th scope="col">Số tiền</th>
          <th scope="col">Nguồn và trạng thái</th><th scope="col">Chi tiết xử lý</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}>
          <td>{formatDateTime(row.receivedAt)}{row.date && <small>Ngày giao dịch: {formatDate(row.date)}</small>}</td>
          <td><strong>{row.amount != null ? formatMoney(row.amount) : "—"}</strong></td>
          <td data-label="Nguồn và trạng thái"><strong>{acbImportStatusLabel(row.status, row.source)}</strong><small>{sources[row.source as keyof typeof sources] ?? row.source}</small></td>
          <td data-label="Chi tiết xử lý">
            <span className="reconciliation-memo">{row.reason}</span>
            {row.memberName && <small>Thành viên: {row.memberName}</small>}
            {row.cancelledBy && <small>Hủy bởi: {row.cancelledBy}{row.cancelledAt && ` · ${formatDateTime(row.cancelledAt)}`}</small>}
            {row.confirmedBy && <small>Xác nhận bởi: {row.confirmedBy}</small>}
          </td>
        </tr>)}</tbody>
      </table> : <p>Không tìm thấy bản ghi phù hợp.</p>}
      <nav className="acb-history-pagination" aria-label="Phân trang lịch sử nhận tiền">
        <span>{total} bản ghi · Trang {page}/{pageCount}</span>
        {page > 1 && <Link href={pageLink(page - 1)} className="button secondary small">Trang trước</Link>}
        {page < pageCount && <Link href={pageLink(page + 1)} className="button secondary small">Trang sau</Link>}
      </nav>
    </section>
  </>;
}
