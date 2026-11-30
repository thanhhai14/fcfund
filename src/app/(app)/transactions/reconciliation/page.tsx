import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { acbEmailImports, members } from "@/db/schema";
import { MutationForm, PendingButton, SubmitButton } from "@/components/mutation-form";
import { PageHeader } from "@/components/page-header";
import { SearchableMemberSelect } from "@/components/searchable-member-select";
import { pendingAcbIosPayment } from "@/lib/acb-ios-payment";
import { ACB_HISTORY_PATH } from "@/lib/acb-import-history";
import { requireUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { formatDate, formatMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { cancelAcbReconciliation, confirmAcbReconciliation } from "./actions";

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
    db.select({ id: members.id, name: members.fullName }).from(members)
      .where(and(eq(members.clubId, user.clubId), eq(members.status, "ACTIVE"))).orderBy(members.fullName),
  ]);
  return <>
    <PageHeader eyebrow="Thu & chi · ACB ONE" title="Chờ đối chiếu"
      description="Chọn thành viên để ghi nhận tiền nộp. Các khoản đang chờ chưa được tính vào sổ quỹ."
      action={<div className="transaction-header-actions">
        <Link href={ACB_HISTORY_PATH} className="button secondary">Lịch sử ACB</Link>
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
          <td><span className="reconciliation-memo">{memo.join(" · ") || "Không có nội dung"}</span><small>{row.reason}</small></td>
          <td>
            <MutationForm action={confirmAcbReconciliation} className="reconciliation-form">
              <input type="hidden" name="id" value={row.id} />
              <SearchableMemberSelect name="memberId" options={memberOptions} required />
              <SubmitButton>Xác nhận</SubmitButton>
            </MutationForm>
            <details className="acb-cancel-details">
              <summary className="button danger small">Hủy đối chiếu</summary>
              <MutationForm action={cancelAcbReconciliation} className="reconciliation-form" closeDisclosureOnSuccess>
                <input type="hidden" name="id" value={row.id} />
                <label>Lý do hủy<textarea name="reason" rows={2} maxLength={500} required placeholder="Ví dụ: Tiền chuyển cá nhân" /></label>
                <PendingButton className="button danger small" pendingLabel="Đang hủy…">Xác nhận hủy</PendingButton>
              </MutationForm>
            </details>
          </td>
          </tr>;
        })}</tbody>
      </table> : <p>Không có khoản tiền nào đang chờ đối chiếu.</p>}
    </section>
  </>;
}
