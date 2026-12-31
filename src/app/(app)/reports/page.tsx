import { hasDebtBank } from "@/lib/vietqr";
import { and, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { avatars, chargeTypes, clubs, debtReminders, fundTransactions, memberCharges, members } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Icon } from "@/components/icon";
import { can } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/constants";
import { formatDate, formatMoney, todayInTimezone } from "@/lib/format";
import { requireUser } from "@/lib/auth";
import { balanceGrid } from "@/lib/balance-forecast";
import { readBalanceCharges } from "@/lib/balance-charges";
import { calculateOpeningBalances } from "@/lib/opening-balance";
import { BalanceCollection, MonthlyReportCollection } from "@/components/report-collections";
import { ReportTabs, type ReportTab } from "@/components/report-tabs";
import { monthlyReport } from "@/lib/monthly-report";
import { currentMemberBalances } from "@/lib/current-member-balance";

export const metadata = { title: "Báo cáo" };

function shiftMonth(month: string, offset: number) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; tab?: string; balancePeriod?: string; balanceMonth?: string; balanceFromMonth?: string; balanceToMonth?: string }>;
}) {
  const user = await requireUser();
  const [viewAll, showClubBalance] = await Promise.all([
    can(PERMISSIONS.OTHER_MEMBER_BALANCES_VIEW),
    can(PERMISSIONS.CLUB_BALANCE_VIEW),
  ]);
  const canRemind = ["ADMIN", "TREASURER"].includes(user.role) && await can(PERMISSIONS.DEBT_REMINDERS_SEND);
  if (!viewAll && !user.memberId) redirect("/dashboard");

  const params = await searchParams;
  const requestedMonth = params.month;
  const initialTab: ReportTab = ["monthly", "balances", "structure"].includes(params.tab ?? "")
    ? params.tab as ReportTab
    : "monthly";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth ?? "")
    ? requestedMonth!
    : todayInTimezone().slice(0, 7);
  const currentMonth = todayInTimezone().slice(0, 7);
  const validMonth = (value?: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? "") ? value! : null;
  const balancePeriod = params.balancePeriod === "all" ? "all" : "range";
  const legacyBalanceMonth = validMonth(params.balanceMonth);
  const requestedBalanceFrom = validMonth(params.balanceFromMonth) ?? legacyBalanceMonth ?? shiftMonth(currentMonth, -1);
  const requestedBalanceTo = validMonth(params.balanceToMonth) ?? legacyBalanceMonth ?? currentMonth;
  const balanceFromMonth = requestedBalanceFrom <= requestedBalanceTo ? requestedBalanceFrom : requestedBalanceTo;
  const balanceToMonth = requestedBalanceFrom <= requestedBalanceTo ? requestedBalanceTo : requestedBalanceFrom;
  const monthStart = `${month}-01`;
  const nextMonthStart = `${shiftMonth(month, 1)}-01`;
  const balanceRangeStart = `${balanceFromMonth}-01`;
  const balanceRangeEnd = `${shiftMonth(balanceToMonth, 1)}-01`;
  const monthLabel = new Intl.DateTimeFormat("vi-VN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${monthStart}T00:00:00Z`));
  const balanceFromLabel = new Intl.DateTimeFormat("vi-VN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${balanceFromMonth}-01T00:00:00Z`));
  const balanceToLabel = new Intl.DateTimeFormat("vi-VN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${balanceToMonth}-01T00:00:00Z`));

  const [club] = await db.select({
    name: clubs.name,
    logoUrl: clubs.logoUrl,
    bankName: clubs.bankName,
    bankCode: clubs.bankCode,
    bankBin: clubs.bankBin,
    bankAccountNumber: clubs.bankAccountNumber,
    bankAccountHolder: clubs.bankAccountHolder,
    updatedAt: clubs.updatedAt,
  }).from(clubs).where(eq(clubs.id, user.clubId)).limit(1);

  const [fundSummary] = await db
    .select({
      income: sql<string>`COALESCE(SUM(CASE WHEN ${fundTransactions.direction} = 'IN' THEN ${fundTransactions.amount} ELSE 0 END), 0)`,
      expense: sql<string>`COALESCE(SUM(CASE WHEN ${fundTransactions.direction} = 'OUT' THEN ${fundTransactions.amount} ELSE 0 END), 0)`,
    })
    .from(fundTransactions)
    .where(and(
      eq(fundTransactions.clubId, user.clubId),
      isNull(fundTransactions.deletedAt),
    ));
  const currentFundBalance = Number(fundSummary?.income ?? 0) - Number(fundSummary?.expense ?? 0);

  const memberRows = await db.select({
    id: members.id,
    code: members.code,
    name: members.fullName,
    status: members.status,
    avatarUpdatedAt: avatars.updatedAt,
  }).from(members).leftJoin(avatars, eq(members.id, avatars.memberId)).where(and(
    eq(members.clubId, user.clubId),
    eq(members.status, "ACTIVE"),
  )).orderBy(members.fullName);
  const visibleMembers = memberRows.filter((member) => viewAll || member.id === user.memberId);
  const visibleMemberIds = new Set(visibleMembers.map((member) => member.id));

  const chargeRows = await readBalanceCharges(user.clubId, [...visibleMemberIds], currentMonth,
    balanceToMonth, balancePeriod === "range" ? balanceRangeEnd : null);
  const paymentRows = await db.select({
    memberId: fundTransactions.memberId,
    amount: fundTransactions.amount,
  }).from(fundTransactions)
    .where(and(
      eq(fundTransactions.clubId, user.clubId),
      eq(fundTransactions.kind, "MEMBER_PAYMENT"),
      isNull(fundTransactions.deletedAt),
      balancePeriod === "range" ? gte(fundTransactions.transactionDate, balanceRangeStart) : undefined,
      balancePeriod === "range" ? lt(fundTransactions.transactionDate, balanceRangeEnd) : undefined,
    ));
  const typeRows = await db.select({
    id: chargeTypes.id,
    name: chargeTypes.name,
    calculation: chargeTypes.calculation,
    iconName: chargeTypes.iconName,
    color: chargeTypes.color,
    defaultAmount: chargeTypes.defaultAmount,
    reportAsIcon: chargeTypes.reportAsIcon,
    reportNextMonth: chargeTypes.reportNextMonth,
    isActive: chargeTypes.isActive,
    total: sql<string>`COALESCE(SUM(${memberCharges.totalAmount}), 0)`,
  }).from(chargeTypes)
    .leftJoin(memberCharges, and(eq(chargeTypes.id, memberCharges.chargeTypeId), isNull(memberCharges.deletedAt)))
    .where(eq(chargeTypes.clubId, user.clubId))
    .groupBy(chargeTypes.id)
    .orderBy(chargeTypes.name);

  const priorPaymentRows = balancePeriod === "range" ? await db.select({ memberId: fundTransactions.memberId, amount: fundTransactions.amount })
      .from(fundTransactions).where(and(
        eq(fundTransactions.clubId, user.clubId),
        eq(fundTransactions.kind, "MEMBER_PAYMENT"),
        isNull(fundTransactions.deletedAt),
        lt(fundTransactions.transactionDate, balanceRangeStart),
      )) : [];
  const openingBalances = calculateOpeningBalances(
    balanceFromMonth,
    balancePeriod === "range" ? chargeRows.filter(row => row.chargeDate < balanceRangeStart) : [],
    priorPaymentRows.filter((row) => row.memberId && visibleMemberIds.has(row.memberId)),
    typeRows,
  );

  const monthly = await monthlyReport(user.clubId, monthStart, nextMonthStart, visibleMembers, typeRows);
  const canShare = viewAll && ["ADMIN", "TREASURER"].includes(user.role);

  const { groups: balanceGroups, memberTotals } = balanceGrid(chargeRows,
    typeRows.map(({ id, name, calculation, iconName, color, defaultAmount, reportAsIcon, reportNextMonth }) =>
      ({ id, name, calculation, iconName, color, defaultAmount, reportAsIcon, reportNextMonth })),
    balanceFromMonth, balanceToMonth, balancePeriod === "all");
  const balancePayments = new Map<string, number>();
  for (const { memberId, amount } of paymentRows) {
    if (memberId) balancePayments.set(memberId, (balancePayments.get(memberId) ?? 0) + amount);
  }
  const balances = visibleMembers.map(member => {
    const totals = memberTotals(member.id);
    const paid = balancePayments.get(member.id) ?? 0;
    const openingBalance = openingBalances.get(member.id) ?? null;
    return { ...member, ...totals, paid, openingBalance, balance: (openingBalance?.amount ?? 0) + paid - totals.charged };
  });
  const estimated = balances.some(row => row.openingEstimate || row.cells.some(cell => cell.estimatedAmount));
  const debt = balances.reduce((sum, row) => sum + Math.max(-row.balance, 0), 0);
  const latestBalances = canRemind ? await currentMemberBalances(user.clubId) : new Map<string, number>();
  const [databaseClock] = canRemind ? await db.select({ epochSeconds: sql<string>`extract(epoch from now())` }).from(clubs).where(eq(clubs.id, user.clubId)).limit(1) : [{ epochSeconds: "0" }];
  const nowMs = Number(databaseClock?.epochSeconds ?? 0) * 1000;
  const reminderHistory = canRemind ? await db.select({ memberId: debtReminders.memberId, createdAt: debtReminders.createdAt }).from(debtReminders).where(eq(debtReminders.clubId, user.clubId)).orderBy(desc(debtReminders.createdAt)) : [];
  const latestReminderAt = new Map<string, number>();
  for (const row of reminderHistory) if (!latestReminderAt.has(row.memberId)) latestReminderAt.set(row.memberId, row.createdAt.getTime());
  const credit = balances.reduce((sum, row) => sum + Math.max(row.balance, 0), 0);

  return (
    <>
      <PageHeader eyebrow="Phân tích" title="Báo cáo quỹ" description="Theo dõi phát sinh tháng và công nợ thành viên" />
      <section className="report-hero">
        <div className="report-hero-balance">
          <small>Số dư quỹ hiện tại</small>
          <strong>{showClubBalance ? formatMoney(currentFundBalance) : "Giới hạn quyền xem"}</strong>
          <span>{showClubBalance ? `Cập nhật đến ${formatDate(todayInTimezone())}` : "Bạn không có quyền xem số dư quỹ"}</span>
        </div>
        <div><small>Còn phải đóng cuối kỳ · chưa lọc{estimated && " · gồm dự kiến"}</small><strong>{formatMoney(debt)}</strong><span>{balancePeriod === "all" ? "Toàn bộ thời gian" : `${balanceFromLabel} – ${balanceToLabel}`} · {balances.filter((row) => row.balance < 0).length} người còn thiếu</span></div>
        <div><small>Tổng đóng dư cuối kỳ · chưa lọc{estimated && " · gồm dự kiến"}</small><strong>{formatMoney(credit)}</strong><span>{balances.filter((row) => row.balance > 0).length} người đóng dư</span></div>
        <div><small>Tỷ lệ hoàn thành · chưa lọc{estimated && " · gồm dự kiến"}</small><strong>{balances.length ? Math.round((balances.filter((row) => row.balance >= 0).length / balances.length) * 100) : 0}%</strong><span>thành viên không còn nợ</span></div>
      </section>
      <ReportTabs
        initialTab={initialTab}
        monthly={<MonthlyReportCollection
          clubName={club?.name ?? "Đội bóng"}
          logoUrl={club?.logoUrl ? `/api/club-assets/logo?v=${club.updatedAt.getTime()}` : null}
          month={month}
          monthLabel={monthLabel}
          previousMonth={shiftMonth(month, -1)}
          nextMonth={shiftMonth(month, 1)}
          {...monthly}
          canShare={canShare}
        />}
        balances={<BalanceCollection
          clubName={club?.name ?? "Đội bóng"}
          fundBalance={showClubBalance ? currentFundBalance : null}
          logoUrl={club?.logoUrl ? `/api/club-assets/logo?v=${club.updatedAt.getTime()}` : null}
          rows={balances.map((row) => ({ ...row, currentBalance: latestBalances.get(row.id) ?? 0, reminderAvailableAt: (latestReminderAt.get(row.id) ?? 0) + 60 * 60 * 1000 > nowMs ? new Date((latestReminderAt.get(row.id) ?? 0) + 60 * 60 * 1000).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : null, avatarVersion: row.avatarUpdatedAt?.getTime() ?? null }))}
          groups={balanceGroups}
          period={balancePeriod}
          fromMonth={balanceFromMonth}
          toMonth={balanceToMonth}
          fromLabel={balanceFromLabel}
          toLabel={balanceToLabel}
          canShare={canShare}
          canRemind={canRemind}
          currentMonth={currentMonth}
          paymentReady={hasDebtBank(club)}
          demo={process.env.FCFUND_REHEARSAL === "1"}
        />}
        structure={<article className="panel report-structure-panel">
          <div className="panel-heading"><div><span className="eyebrow">Cơ cấu lũy kế</span><h2>Khoản phải thu theo loại</h2></div></div>
          <div className="type-report">
            {typeRows.map((row) => <div key={row.id}><span className="stat-icon green" style={{ color: row.color ?? undefined }}><Icon name={row.iconName} /></span><span><strong>{row.name}</strong><small>Tổng phát sinh</small></span><b>{formatMoney(Number(row.total))}</b></div>)}
          </div>
        </article>}
      />
    </>
  );
}
