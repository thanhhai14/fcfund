import type { Metadata } from "next";
import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { avatars, chargeTypes, clubs, fundTransactions, members } from "@/db/schema";
import { APP_NAME } from "@/lib/constants";
import { todayInTimezone } from "@/lib/format";
import { balanceGrid } from "@/lib/balance-forecast";
import { readBalanceCharges } from "@/lib/balance-charges";
import { calculateOpeningBalances } from "@/lib/opening-balance";
import { MonthlyReportCollection } from "@/components/report-collections";
import { monthlyReport } from "@/lib/monthly-report";
import { PublicReportCollection, type PublicReportRow } from "@/components/public-report-collection";

export const dynamic = "force-dynamic";

type Params = { searchParams: Promise<{ tab?: string; month?: string; omit?: string; period?: string; fromMonth?: string; toMonth?: string }> };

export async function generateMetadata({ searchParams }: Params): Promise<Metadata> {
  const params = await searchParams;
  if (params.tab === "monthly") {
    const title = "Báo cáo " + monthLabel(validMonth(params.month) ?? todayInTimezone().slice(0, 7));
    return { title, description: "Các khoản phát sinh trong tháng của đội bóng.",
      robots: { index: false, follow: false }, openGraph: { title, type: "website" } };
  }
  const title = "Báo cáo theo kỳ công khai";
  const description = "Báo cáo các khoản phát sinh, tiền đã đóng và số dư còn lại của đội bóng.";
  return { title, description, robots: { index: false, follow: false }, openGraph: { type: "website", title, description } };
}

function shiftMonth(month: string, offset: number) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

function monthLabel(month: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
}

function validMonth(value?: string) {
  return typeof value === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value ?? "") ? value! : null;
}

export default async function PublicReportPage({ searchParams }: Params) {
  const params = await searchParams;
  if (params.tab && params.tab !== "balances" && params.tab !== "monthly") notFound();

  const currentMonth = todayInTimezone().slice(0, 7);
  const period = params.period === "all" ? "all" : "range";
  const requestedFrom = validMonth(params.fromMonth) ?? shiftMonth(currentMonth, -1);
  const requestedTo = validMonth(params.toMonth) ?? currentMonth;
  const fromMonth = requestedFrom <= requestedTo ? requestedFrom : requestedTo;
  const toMonth = requestedFrom <= requestedTo ? requestedTo : requestedFrom;
  const rangeStart = `${fromMonth}-01`;
  const rangeEnd = `${shiftMonth(toMonth, 1)}-01`;

  const [club] = await db.select({ id: clubs.id, name: clubs.name, logoUrl: clubs.logoUrl, updatedAt: clubs.updatedAt }).from(clubs).limit(1);
  if (!club) notFound();

  if (params.tab === "monthly") {
    const month = validMonth(params.month) ?? currentMonth;
    const nextMonth = shiftMonth(month, 1);
    const [roster, definitions] = await Promise.all([
      db.select({ id: members.id, name: members.fullName, avatarUpdatedAt: avatars.updatedAt })
        .from(members).leftJoin(avatars, eq(members.id, avatars.memberId))
        .where(and(eq(members.clubId, club.id), eq(members.status, "ACTIVE"))).orderBy(members.fullName),
      db.select({ id: chargeTypes.id, name: chargeTypes.name, iconName: chargeTypes.iconName,
        color: chargeTypes.color, reportAsIcon: chargeTypes.reportAsIcon, isActive: chargeTypes.isActive })
        .from(chargeTypes).where(eq(chargeTypes.clubId, club.id)).orderBy(chargeTypes.name),
    ]);
    const data = await monthlyReport(club.id, month+"-01", nextMonth+"-01", roster, definitions);
    return <MonthlyReportCollection {...data} publicView clubName={club.name}
      logoUrl={club.logoUrl ? `/api/public-report/logo?v=${club.updatedAt.getTime()}` : null}
      month={month} monthLabel={monthLabel(month)} previousMonth={shiftMonth(month, -1)} nextMonth={nextMonth} />;
  }

  const paymentDateFilters = period === "range" ? [gte(fundTransactions.transactionDate, rangeStart), lt(fundTransactions.transactionDate, rangeEnd)] : [];
  const [memberRows, paymentRows, typeRows] = await Promise.all([
    db.select({ id: members.id, name: members.fullName, avatarUpdatedAt: avatars.updatedAt })
      .from(members)
      .leftJoin(avatars, eq(members.id, avatars.memberId))
      .where(and(eq(members.clubId, club.id), eq(members.status, "ACTIVE")))
      .orderBy(members.fullName),
    db.select({ memberId: fundTransactions.memberId, amount: fundTransactions.amount })
      .from(fundTransactions)
      .where(and(eq(fundTransactions.clubId, club.id), eq(fundTransactions.kind, "MEMBER_PAYMENT"), isNull(fundTransactions.deletedAt), ...paymentDateFilters)),
    db.select({ id: chargeTypes.id, name: chargeTypes.name, calculation: chargeTypes.calculation, iconName: chargeTypes.iconName, color: chargeTypes.color, reportNextMonth: chargeTypes.reportNextMonth })
      .from(chargeTypes)
      .where(eq(chargeTypes.clubId, club.id)),
  ]);

  const [chargeRows, priorPaymentRows] = await Promise.all([
    readBalanceCharges(club.id, memberRows.map(m => m.id), currentMonth, toMonth, period === "range" ? rangeEnd : null),
    period === "range" ? db.select({ memberId: fundTransactions.memberId, amount: fundTransactions.amount })
      .from(fundTransactions).where(and(
        eq(fundTransactions.clubId, club.id),
        eq(fundTransactions.kind, "MEMBER_PAYMENT"),
        isNull(fundTransactions.deletedAt),
        lt(fundTransactions.transactionDate, rangeStart),
      )) : [],
  ]);
  const visibleMemberIds = new Set(memberRows.map((member) => member.id));
  const openingBalances = calculateOpeningBalances(
    fromMonth,
    period === "range" ? chargeRows.filter(row => row.chargeDate < rangeStart) : [],
    priorPaymentRows.filter((row) => row.memberId && visibleMemberIds.has(row.memberId)),
    typeRows,
  );

  const { groups, memberTotals } = balanceGrid(chargeRows, typeRows, fromMonth, toMonth, period === "all");
  const paidByMember = new Map<string, number>();
  paymentRows.forEach((payment) => {
    if (payment.memberId) paidByMember.set(payment.memberId, (paidByMember.get(payment.memberId) ?? 0) + payment.amount);
  });
  const rows: PublicReportRow[] = memberRows.map((member) => {
    const { cells: memberCells, charged, openingEstimate } = memberTotals(member.id);
    const paid = paidByMember.get(member.id) ?? 0;
    return {
      id: member.id,
      name: member.name,
      avatarVersion: member.avatarUpdatedAt?.getTime() ?? null,
      charged, openingEstimate,
      paid,
      balance: (openingBalances.get(member.id)?.amount ?? 0) + paid - charged,
      openingBalance: openingBalances.get(member.id) ?? null,
      cells: memberCells,
    };
  }).sort((left, right) => left.balance - right.balance || left.name.localeCompare(right.name, "vi"));

  const omitted = typeof params.omit === "string" ? params.omit : undefined;
  return <PublicReportCollection currentMonth={currentMonth} key={JSON.stringify([period, fromMonth, toMonth, omitted])} omitted={omitted}
    clubName={club.name}
    logoUrl={club.logoUrl ? `/api/public-report/logo?v=${club.updatedAt.getTime()}` : null}
    rows={rows}
    groups={groups}
    period={period}
    fromMonth={fromMonth}
    toMonth={toMonth}
    fromLabel={monthLabel(fromMonth)}
    toLabel={monthLabel(toMonth)}
    appName={APP_NAME}
  />;
}
