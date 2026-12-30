import { NewTransactionForm } from "@/components/new-transaction-form";
import { and, isNotNull, count, desc, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { acbEmailImports, avatars, fundCategories, fundTransactions, matches, members, users } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Disclosure } from "@/components/disclosure";
import { Icon } from "@/components/icon";
import { can } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/constants";
import { formatDate, shiftDate, todayInTimezone } from "@/lib/format";
import { requireUser } from "@/lib/auth";
import { TransactionsCollection } from "@/components/transactions-collection";
import { pendingAcbIosPayment } from "@/lib/acb-ios-payment";

export const metadata = { title: "Thu & chi" };

export default async function TransactionsPage() {
  const user = await requireUser();
  if (!(await can(PERMISSIONS.EXPENSES_VIEW))) redirect("/dashboard");
  const canManage = await can(PERMISSIONS.EXPENSES_MANAGE);
  const canReconcile = await can(PERMISSIONS.PAYMENTS_MANAGE);
  const [pending] = canReconcile ? await db.select({ total: count() }).from(acbEmailImports)
    .where(pendingAcbIosPayment(user.clubId)) : [];
  const today = todayInTimezone();
  const defaultDateFrom = shiftDate(today, -30);

  const rows = await db
    .select({
      id: fundTransactions.id,
      direction: fundTransactions.direction,
      kind: fundTransactions.kind,
      source: fundTransactions.source,
      hasCreator: isNotNull(fundTransactions.createdBy).mapWith(Boolean),
      creatorName: users.displayName,
      importedAt: acbEmailImports.createdAt,
      emailReceivedAt: acbEmailImports.receivedAt,
      amount: fundTransactions.amount,
      date: fundTransactions.transactionDate,
      note: fundTransactions.note,
      memberId: fundTransactions.memberId,
      memberName: members.fullName,
      memberCode: members.code,
      avatarUpdatedAt: avatars.updatedAt,
      categoryName: fundCategories.name,
      matchDate: matches.playedOn,
    })
    .from(fundTransactions)
    .leftJoin(acbEmailImports, eq(acbEmailImports.transactionId, fundTransactions.id))
    .leftJoin(users, eq(fundTransactions.createdBy, users.id))
    .leftJoin(members, eq(fundTransactions.memberId, members.id))
    .leftJoin(avatars, eq(members.id, avatars.memberId))
    .leftJoin(fundCategories, eq(fundTransactions.categoryId, fundCategories.id))
    .leftJoin(matches, eq(fundTransactions.matchId, matches.id))
    .where(and(eq(fundTransactions.clubId, user.clubId), isNull(fundTransactions.deletedAt)))
    .orderBy(desc(fundTransactions.transactionDate), desc(fundTransactions.createdAt));
  const canCreate = canManage || canReconcile;
  const balance = canManage && await can(PERMISSIONS.CLUB_BALANCE_VIEW)
    ? rows.reduce((total, row) => total + (row.direction === "IN" ? row.amount : -row.amount), 0) : null;
  const memberRows = canCreate ? await db.select({ id: members.id, fullName: members.fullName, code: members.code, phone: members.phone, avatarUpdatedAt: avatars.updatedAt }).from(members).leftJoin(avatars, eq(members.id, avatars.memberId))
    .where(and(eq(members.clubId, user.clubId), eq(members.status, "ACTIVE"))).orderBy(members.fullName) : [];
  const categories = canCreate ? await db.select().from(fundCategories)
    .where(and(eq(fundCategories.clubId, user.clubId), eq(fundCategories.isActive, true))).orderBy(fundCategories.direction, fundCategories.name) : [];
  const matchRows = canCreate ? await db.select().from(matches)
    .where(and(eq(matches.clubId, user.clubId), isNull(matches.deletedAt), isNull(matches.hiddenAt))).orderBy(desc(matches.playedOn)).limit(30) : [];
  const header = (
      <PageHeader
        className="transactions-page-header"
        eyebrow="Sổ tiền quỹ"
        title="Thu & chi"
        description="Chỉ phản ánh tiền thực tế đã vào hoặc ra khỏi quỹ"
        action={(canManage || canReconcile) ? (
          <div className="transaction-header-actions">
          {canReconcile && <Link href="/transactions/reconciliation" className="button secondary">Chờ đối chiếu ({pending?.total ?? 0})</Link>}
          {canCreate && (
          <Disclosure label={<><Icon name="plus" /><span>Thêm giao dịch</span></>} className="action-disclosure wide-popover">
            <NewTransactionForm canPay={canReconcile} canManage={canManage} balance={balance} today={today}
              members={memberRows.map(m => ({ id: m.id, name: m.fullName, code: m.code, phone: m.phone, avatarVersion: m.avatarUpdatedAt }))}
              categories={categories.map(({ id, direction, name }) => ({ id, direction, name }))}
              matches={matchRows.map(m => ({ id: m.id, label: formatDate(m.playedOn) }))} />
          </Disclosure>
          )}
          </div>
        ) : undefined}
      />
  );
  return (
    <>
      <TransactionsCollection header={header} rows={rows} canManage={canManage} memberOptions={memberRows.map((member) => ({ id: member.id, name: member.fullName }))} defaultDateFrom={defaultDateFrom} defaultDateTo={today} />
    </>
  );
}
