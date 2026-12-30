import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { receiptLabel, receiptSources as sources } from "@/lib/banking/source";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db";
import { bankReceipts, activityLogs, fundTransactions, members, users } from "@/db/schema";
import { BANK_HISTORY_PATH, BANK_IMPORT_STATUSES, BANK_RECONCILIATION_CANCEL_EVENT, bankImportStatusLabel } from "@/lib/banking/history";
import { requireUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { can } from "@/lib/permissions";

export const metadata = { title: "Lịch sử nhận tiền" };
const PAGE_SIZE = 30;

export default async function BankHistoryPage({ searchParams }: {
  searchParams: Promise<{ source?: string; status?: string; page?: string }>;
}) {
  const user = await requireUser();
  if (!(await can(PERMISSIONS.PAYMENTS_MANAGE))) redirect("/dashboard");

  const params = await searchParams;
  const filter = params.source === "ACB_IOS" ? "BANK_NOTIFICATION" : params.source;
  const source = typeof filter === "string" && Object.hasOwn(sources, filter) ? filter : "";
  const status = typeof params.status === "string" && Object.hasOwn(BANK_IMPORT_STATUSES, params.status) ? params.status : "";
  const requestedPage = Number(params.page);
  const where = and(eq(bankReceipts.clubId, user.clubId),
    source ? inArray(bankReceipts.source, source === "BANK_NOTIFICATION" ? [source, "ACB_IOS"] : [source]) : undefined,
    status ? eq(bankReceipts.status, status) : undefined);
  const [{ total }] = await db.select({ total: count() }).from(bankReceipts).where(where);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Number.isSafeInteger(requestedPage) ? Math.min(pageCount, Math.max(1, requestedPage)) : 1;
  const rows = await db.select({
    id: bankReceipts.id, bankCode: bankReceipts.bankCode, eventId: bankReceipts.messageId, source: bankReceipts.source, status: bankReceipts.status, reason: bankReceipts.reason,
    amount: bankReceipts.amount, date: bankReceipts.transactionDate, receivedAt: bankReceipts.receivedAt,
    memberName: members.fullName, confirmedBy: users.displayName,
    account: bankReceipts.accountSuffix, linked: bankReceipts.linkedManual,
    reviewedAt: bankReceipts.reviewedAt, transactionId: bankReceipts.transactionId,
    postedAmount: fundTransactions.amount, postedDate: fundTransactions.transactionDate,
    postedMember: fundTransactions.memberId, memberId: bankReceipts.memberId,
    cancelledBy: sql<string | null>`${activityLogs.afterData}->>'actorName'`,
    cancelledAt: activityLogs.createdAt,
  }).from(bankReceipts)
    .leftJoin(members, and(eq(members.id, bankReceipts.memberId), eq(members.clubId, user.clubId)))
    .leftJoin(fundTransactions, and(eq(fundTransactions.id, bankReceipts.transactionId), eq(fundTransactions.clubId, user.clubId)))
    .leftJoin(users, and(eq(users.id, sql`coalesce(${bankReceipts.reviewedBy}, ${fundTransactions.createdBy})`), eq(users.clubId, user.clubId)))
    .leftJoin(activityLogs, and(eq(activityLogs.entityType, BANK_RECONCILIATION_CANCEL_EVENT),
      eq(activityLogs.entityId, bankReceipts.id), eq(activityLogs.clubId, user.clubId)))
    .where(where).orderBy(desc(bankReceipts.receivedAt), desc(bankReceipts.id))
    .limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE);

  function pageLink(target: number) {
    const query = new URLSearchParams({ page: String(target) });
    if (source) query.set("source", source);
    if (status) query.set("status", status);
    return BANK_HISTORY_PATH + "?" + query.toString();
  }

  return <>
    <PageHeader eyebrow="Thu & chi" title="Lịch sử nhận tiền"
      description="Tra cứu toàn bộ lượt xử lý từ thông báo và email ngân hàng. Chỉ các khoản đã ghi nhận mới được tính vào sổ quỹ."
      action={<Link href="/transactions/reconciliation" className="button secondary">Về Chờ đối chiếu</Link>} />
    <section className="panel reconciliation-panel" aria-label="Lịch sử xử lý giao dịch ngân hàng">
      <form action={BANK_HISTORY_PATH} method="get" className="acb-history-controls">
        <label>Nguồn<select name="source" defaultValue={source}><option value="">Mọi nguồn</option>
          {Object.entries(sources).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Trạng thái<select name="status" defaultValue={status}><option value="">Mọi trạng thái</option>
          {Object.entries(BANK_IMPORT_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <button type="submit" className="button primary">Lọc</button>
      </form>
      {rows.length ? <table className="data-table reconciliation-table">
        <thead><tr><th scope="col">Thời điểm nhận</th><th scope="col">Số tiền</th>
          <th scope="col">Nguồn và trạng thái</th><th scope="col">Chi tiết xử lý</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}>
          <td>{formatDateTime(row.receivedAt)}{row.date && <small>Ngày giao dịch: {formatDate(row.date)}</small>}</td>
          <td><strong>{row.amount != null ? formatMoney(row.amount) : "—"}</strong></td>
          <td data-label="Nguồn và trạng thái"><strong>{bankImportStatusLabel(row.status, row.source)}</strong><small>{receiptLabel(row.source, row.bankCode)}{row.account && " · •••• " + row.account}</small></td>
          <td data-label="Chi tiết xử lý">
            {row.source === "BANK_API" && <small className="reconciliation-memo">Mã sự kiện: {row.eventId}</small>}
            <span className="reconciliation-memo">{row.reason}</span>
            {row.memberName && <small>Thành viên: {row.memberName}</small>}
            {row.cancelledBy && <small>Hủy bởi: {row.cancelledBy}{row.cancelledAt && ` · ${formatDateTime(row.cancelledAt)}`}</small>}
            {row.confirmedBy && !row.cancelledBy && <small>{row.linked ? "Liên kết" : "Xác nhận"} bởi: {row.confirmedBy}{row.reviewedAt && " · " + formatDateTime(row.reviewedAt)}</small>}
            {row.transactionId && <small>Giao dịch #{row.transactionId.slice(0,8)}{row.linked && " · Nhập tay"}</small>}
            {row.transactionId && row.status !== "REVERSED" && (row.postedAmount !== row.amount || row.postedMember !== row.memberId || row.postedDate !== row.date) &&
              <small>Khác dữ liệu ngân hàng: {row.postedDate && formatDate(row.postedDate)} · {row.postedAmount && formatMoney(row.postedAmount)}{row.postedMember !== row.memberId && " · Khác thành viên"}</small>}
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
