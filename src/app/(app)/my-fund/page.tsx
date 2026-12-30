import { paymentSource, sourceLabels } from "@/lib/banking/source";
import { and, desc, eq, isNull, lt, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import Form from "next/form";
import { PageHeader } from "@/components/page-header";
import { CompactMonthInput } from "@/components/collection-controls";
import { PendingButton } from "@/components/mutation-form";
import { OpeningBalanceBadge } from "@/components/opening-balance-badge";
import { Icon } from "@/components/icon";
import { db } from "@/db";
import { clubs, chargeTypes, fundTransactions, memberCharges, members } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { currentMemberBalances } from "@/lib/current-member-balance";
import { canViewMyFund } from "@/lib/permissions";
import { formatDate, formatMoney, todayInTimezone } from "@/lib/format";
import { fundPeriod, personalPeriod } from "@/lib/my-fund";
import { FundPayment } from "./payment";
import "./my-fund.css";

export const metadata = { title: "Quỹ của tôi" };

export default async function MyFund({ searchParams }: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const user = await requireUser();
  const memberId = user.memberId;
  if (!memberId || !await canViewMyFund(memberId)) notFound();
  const [member] = await db.select({ name: members.fullName, timezone: clubs.timezone })
    .from(members).innerJoin(clubs, eq(members.clubId, clubs.id))
    .where(and(eq(members.id, memberId), eq(members.clubId, user.clubId))).limit(1);
  if (!member) notFound();
  const today = todayInTimezone(member.timezone);
  const params = await searchParams;
  const { start, end } = fundPeriod(today, params.from, params.to);
  const until = sql`(${end + "-01"}::date + interval '1 month')`;
  const [balances, charges, payments] = await Promise.all([
    currentMemberBalances(user.clubId, member.timezone, memberId),
    db.select({
      id: memberCharges.id, memberId: memberCharges.memberId, chargeTypeId: memberCharges.chargeTypeId, name: chargeTypes.name,
      iconName: chargeTypes.iconName, color: chargeTypes.color,
      quantity: memberCharges.quantity, totalAmount: memberCharges.totalAmount, chargeDate: memberCharges.chargeDate,
      reportNextMonthSnapshot: memberCharges.reportNextMonthSnapshot,
    }).from(memberCharges).innerJoin(chargeTypes, and(eq(chargeTypes.id, memberCharges.chargeTypeId), eq(chargeTypes.clubId, user.clubId)))
      .where(and(eq(memberCharges.clubId, user.clubId), eq(memberCharges.memberId, memberId),
        isNull(memberCharges.deletedAt), lt(memberCharges.chargeDate, until))),
    db.select({ id: fundTransactions.id, date: fundTransactions.transactionDate, amount: fundTransactions.amount, source: fundTransactions.source, creator: fundTransactions.createdBy })
      .from(fundTransactions).where(and(eq(fundTransactions.clubId, user.clubId), eq(fundTransactions.memberId, memberId),
        eq(fundTransactions.kind, "MEMBER_PAYMENT"), isNull(fundTransactions.deletedAt), lt(fundTransactions.transactionDate, until)))
      .orderBy(desc(fundTransactions.transactionDate), desc(fundTransactions.createdAt)),
  ]);
  const balance = balances.get(memberId) ?? 0;
  const { opening, items, history, charged, paid, closing } = personalPeriod(memberId, start, end, charges, payments);
  return <>
    <PageHeader title="Quỹ của tôi" eyebrow={member.name} />
    <div className="personal-fund">
      <section className="hero-balance">
        <div>
          <span>{balance < 0 ? "Còn phải đóng" : balance > 0 ? "Đã đóng dư" : "Đã đóng đủ"}</span>
          <strong>{formatMoney(Math.abs(balance))}</strong>
          <small>Tính đến {formatDate(today)} · Không phụ thuộc kỳ tra cứu</small>
        </div>
        <div className="hero-mark"><Icon name="wallet" /></div>
        {balance < 0 && <FundPayment key={balance} debt={-balance} demo={process.env.FCFUND_REHEARSAL === "1"} />}
      </section>
      <section className="panel personal-period">
        <h2>Chi tiết kỳ</h2>
        <Form key={JSON.stringify(params)} action="/my-fund" className="balance-period-controls">
          <CompactMonthInput name="from" value={start} label="Từ tháng" />
          <span aria-hidden="true">→</span>
          <CompactMonthInput name="to" value={end} label="Đến tháng" />
          <PendingButton pendingLabel="Đang tải…">Xem</PendingButton>
        </Form>
        <div className="personal-line"><span>Số dư trước kỳ</span>{opening ? <OpeningBalanceBadge balance={opening} /> : <b>{formatMoney(0)}</b>}</div>
        <div className="personal-line"><span>Phát sinh</span><b>{formatMoney(charged)}</b></div>
        <div className="personal-line"><span>Đã đóng</span><b className="money-in">{formatMoney(paid)}</b></div>
        <div className="personal-line"><strong>Số dư cuối kỳ</strong><b className={closing < 0 ? "money-out" : "money-in"}>{formatMoney(closing)}</b></div>
      </section>
    </div>
    <div className="personal-fund">
      <section className="panel">
        <h2>Khoản phát sinh trong kỳ ({items.length})</h2>
        <div className="fund-scroll" role="region" aria-label="Khoản phát sinh trong kỳ" tabIndex={0}>
        {!items.length && <p className="panel-note">Không có khoản phát sinh trong kỳ.</p>}
        {items.map(item => <div className="personal-line" key={item.id}>
          <div><strong><Icon name={item.iconName} color={item.color ?? undefined} /> {item.name} × {item.quantity}</strong>
            <small>{formatDate(item.chargeDate)}{item.month !== item.chargeDate.slice(0,7) && ` · Tính vào tháng ${item.month.slice(5)}/${item.month.slice(0,4)}`}</small>
          </div>
          <b>{formatMoney(item.totalAmount)}</b>
        </div>)}
        </div>
      </section>
      <section className="panel">
        <h2>Lịch sử đóng tiền trong kỳ ({history.length})</h2>
        <div className="fund-scroll" role="region" aria-label="Lịch sử đóng tiền trong kỳ" tabIndex={0}>
        {!history.length && <p className="panel-note">Chưa ghi nhận khoản nộp trong kỳ.</p>}
        {history.map(payment => <div className="personal-line" key={payment.id}>
          <div><strong>{formatDate(payment.date)}</strong>
            <small>{sourceLabels[paymentSource(payment.source, !!payment.creator)]}</small>
          </div>
          <b className="money-in">+{formatMoney(payment.amount)}</b>
        </div>)}
        </div>
      </section>
    </div>
  </>;
}
