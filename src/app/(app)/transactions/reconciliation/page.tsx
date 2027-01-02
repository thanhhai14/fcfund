import { and, desc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { availablePayment } from "@/lib/banking/reconciliation";
import { avatars, bankReceipts, members, fundTransactions as fund } from "@/db/schema";
import { BankReconciliationActions } from "@/components/bank-reconciliation-actions";
import { PageHeader } from "@/components/page-header";
import { pendingPayment } from "@/lib/banking/reconciliation";
import { BANK_HISTORY_PATH } from "@/lib/banking/history";
import { requireUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { formatDate, formatMoney } from "@/lib/format";
import { can } from "@/lib/permissions";

export const metadata = { title: "Chờ đối chiếu" };

export default async function ReconciliationPage() {
  const user = await requireUser();
  if (!(await can(PERMISSIONS.PAYMENTS_MANAGE))) redirect("/dashboard");

  const [rows, memberOptions] = await Promise.all([
    db.select({
      id: bankReceipts.id, amount: bankReceipts.amount, date: bankReceipts.transactionDate,
      memberId: bankReceipts.memberId, memo: bankReceipts.content, reason: bankReceipts.reason,
    }).from(bankReceipts).where(pendingPayment(user.clubId))
      .orderBy(desc(bankReceipts.transactionDate), desc(bankReceipts.receivedAt), desc(bankReceipts.id)),
    db.select({ id: members.id, name: members.fullName, code: members.code, avatarVersion: avatars.updatedAt })
      .from(members)
      .leftJoin(avatars, eq(members.id, avatars.memberId))
      .where(and(eq(members.clubId, user.clubId), eq(members.status, "ACTIVE"))).orderBy(members.fullName),
  ]);
  const amounts = [...new Set(rows.flatMap(r => r.amount ? [r.amount] : []))];
  const candidates = amounts.length ? await db.select({
    id: fund.id, memberId: fund.memberId, date: fund.transactionDate, amount: fund.amount, note: fund.note,
  }).from(fund).where(and(availablePayment(db, user.clubId), inArray(fund.amount, amounts)))
    .orderBy(desc(fund.transactionDate), desc(fund.createdAt)) : [];
  return <>
    <PageHeader eyebrow="Thu & chi · Ngân hàng" title="Chờ đối chiếu"
      description="Nếu đã nhập tay, hãy liên kết khoản có sẵn để không cộng tiền lần nữa."
      action={<div className="transaction-header-actions">
        <Link href={BANK_HISTORY_PATH} className="button secondary">Lịch sử nhận tiền</Link>
        <Link href="/transactions" className="button secondary">Về Thu & chi</Link>
      </div>} />
    <section className="panel reconciliation-panel" aria-label="Danh sách khoản tiền chờ đối chiếu">
      {rows.length ? <table className="data-table reconciliation-table">
        <thead><tr><th scope="col">Ngày giao dịch</th><th scope="col">Số tiền</th>
          <th scope="col">Nội dung chuyển khoản</th><th scope="col">Đối chiếu</th></tr></thead>
        <tbody>{rows.map((row) => {
          const [time, ...memo] = (row.memo ?? "").split(" · ");
          return <tr key={row.id}>
          <td>{row.date ? formatDate(row.date) : "—"}{time && <small>{time}</small>}</td>
          <td><strong>{row.amount != null ? formatMoney(row.amount) : "—"}</strong></td>
          <td data-label="Nội dung chuyển khoản"><span className="reconciliation-memo">{memo.join(" · ") || "Không có nội dung"}</span><small>{row.reason}</small></td>
          <td data-label="Đối chiếu"><BankReconciliationActions id={row.id} initialMember={row.memberId ?? ""} candidates={candidates.filter(c => c.amount === row.amount)} memberOptions={memberOptions} amount={row.amount} date={row.date} /></td>
          </tr>;
        })}</tbody>
      </table> : <p>Không có khoản tiền nào đang chờ đối chiếu.</p>}
    </section>
  </>;
}
