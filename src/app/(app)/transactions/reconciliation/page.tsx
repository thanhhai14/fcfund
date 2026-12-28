import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { acbEmailImports, members } from "@/db/schema";
import { AcbReconciliationActions } from "@/components/acb-reconciliation-actions";
import { PageHeader } from "@/components/page-header";
import { pendingAcbIosPayment } from "@/lib/acb-ios-payment";
import { ACB_HISTORY_PATH } from "@/lib/acb-import-history";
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
      id: acbEmailImports.id, amount: acbEmailImports.amount, date: acbEmailImports.transactionDate,
      memo: acbEmailImports.content, reason: acbEmailImports.reason,
    }).from(acbEmailImports).where(pendingAcbIosPayment(user.clubId))
      .orderBy(desc(acbEmailImports.transactionDate), desc(acbEmailImports.receivedAt), desc(acbEmailImports.id)),
    db.select({ id: members.id, name: members.fullName, code: members.code }).from(members)
      .where(and(eq(members.clubId, user.clubId), eq(members.status, "ACTIVE"))).orderBy(members.fullName),
  ]);
  return <>
    <PageHeader eyebrow="Thu & chi · Ngân hàng" title="Chờ đối chiếu"
      description="Chọn thành viên để ghi nhận tiền nộp. Các khoản đang chờ chưa được tính vào sổ quỹ."
      action={<div className="transaction-header-actions">
        <Link href={ACB_HISTORY_PATH} className="button secondary">Lịch sử nhận tiền</Link>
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
          <td data-label="Đối chiếu"><AcbReconciliationActions id={row.id} memberOptions={memberOptions} amount={row.amount} date={row.date} /></td>
          </tr>;
        })}</tbody>
      </table> : <p>Không có khoản tiền nào đang chờ đối chiếu.</p>}
    </section>
  </>;
}
