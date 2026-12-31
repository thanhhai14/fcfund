import Link from "next/link";
import { and, asc, gte, desc, eq, isNull, lt, lte, sql } from "drizzle-orm";
import { readBalanceCharges } from "@/lib/balance-charges";
import { forecastLimit } from "@/lib/balance-forecast";
import { getBalanceReportMonth, summarizeBalancePeriodPayments } from "@/lib/balance-report";
import { db } from "@/db";
import {
  chargeTypes,
  avatars,
  fundCategories,
  fundTransactions,
  memberCharges,
  members,
  matches,
  matchParticipants,
  matchRsvps,
  matchTeams,
  matchTeamVersions,
} from "@/db/schema";
import { Icon } from "@/components/icon";
import { PageHeader } from "@/components/page-header";
import { SeedVoteReturn } from "@/components/seed-vote-return";
import { can, canViewMyFund } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/constants";
import { formatDate, formatLongDate, formatMoney, monthStart, todayInTimezone } from "@/lib/format";
import { requireUser } from "@/lib/auth";
import { getMatchResultChargeTypeId, getMatchLifecycle, hasRecordedMatchResult, isMatchRsvpClosed } from "@/lib/match-lifecycle";
import { DashboardVote } from "@/components/dashboard-vote";
import { setMyMatchRsvpAction } from "../matches/actions";
import { MemberIdentity } from "@/components/member-identity";

export const metadata = { title: "Tổng quan" };

function metricNumberRecord(metrics: unknown, key: string): Record<string, number> {
  if (typeof metrics === "string") {
    try {
      return metricNumberRecord(JSON.parse(metrics), key);
    } catch {
      return {};
    }
  }
  if (!metrics || typeof metrics !== "object" || Array.isArray(metrics)) return {};
  const value = (metrics as Record<string, unknown>)[key];
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).flatMap(([name, amount]) =>
    typeof amount === "number" && Number.isFinite(amount) ? [[name, amount]] : [],
  ));
}

export default async function DashboardPage() {
  const user = await requireUser();
  const showClubBalance = await can(PERMISSIONS.CLUB_BALANCE_VIEW);
  const showOtherBalances = await can(PERMISSIONS.OTHER_MEMBER_BALANCES_VIEW);
  const [myFund, showTransactions, showMatches, showTypes, viewTeams, manageTeams] = await Promise.all([
    canViewMyFund(user.memberId),
    can(PERMISSIONS.EXPENSES_VIEW), can(PERMISSIONS.MATCHES_VIEW),
    can(PERMISSIONS.CHARGES_VIEW_ALL), can(PERMISSIONS.MATCH_TEAMS_VIEW), can(PERMISSIONS.MATCH_TEAMS_MANAGE),
  ]);
  const today = todayInTimezone();
  const currentMonth = monthStart(today);
  const period = today.slice(0, 7);
  const nextMonth = forecastLimit(period) + "-01";

  const [fundSummary] = showClubBalance || showTransactions ? await db
    .select({
      income: sql<string>`COALESCE(SUM(CASE WHEN ${fundTransactions.direction} = 'IN' THEN ${fundTransactions.amount} ELSE 0 END), 0)`,
      expense: sql<string>`COALESCE(SUM(CASE WHEN ${fundTransactions.direction} = 'OUT' THEN ${fundTransactions.amount} ELSE 0 END), 0)`,
      monthIncome: sql<string>`COALESCE(SUM(CASE WHEN ${fundTransactions.direction} = 'IN' AND ${fundTransactions.transactionDate} >= ${currentMonth} THEN ${fundTransactions.amount} ELSE 0 END), 0)`,
      monthExpense: sql<string>`COALESCE(SUM(CASE WHEN ${fundTransactions.direction} = 'OUT' AND ${fundTransactions.transactionDate} >= ${currentMonth} THEN ${fundTransactions.amount} ELSE 0 END), 0)`,
    })
    .from(fundTransactions)
    .where(and(eq(fundTransactions.clubId, user.clubId), isNull(fundTransactions.deletedAt))) : [];

  // Every earlier charge is due by this month, including those shifted one month.
  const priorCharges = await db
    .select({
      memberId: memberCharges.memberId,
      amount: sql<string>`COALESCE(SUM(${memberCharges.totalAmount}), 0)`,
    })
    .from(memberCharges)
    .where(and(eq(memberCharges.clubId, user.clubId), isNull(memberCharges.deletedAt),
      lt(memberCharges.chargeDate, currentMonth),
      showOtherBalances ? undefined : user.memberId ? eq(memberCharges.memberId, user.memberId) : sql`false`))
    .groupBy(memberCharges.memberId);

  const paymentSums = await db
    .select({
      memberId: fundTransactions.memberId,
      amount: sql<string>`COALESCE(SUM(${fundTransactions.amount}), 0)`,
    })
    .from(fundTransactions)
    .where(
      and(
        eq(fundTransactions.clubId, user.clubId),
        eq(fundTransactions.kind, "MEMBER_PAYMENT"),
        lt(fundTransactions.transactionDate, nextMonth),
        showOtherBalances ? undefined : user.memberId ? eq(fundTransactions.memberId, user.memberId) : sql`false`,
        isNull(fundTransactions.deletedAt),
      ),
    )
    .groupBy(fundTransactions.memberId);

  const memberRows = await db
    .select({ id: members.id, name: members.fullName, code: members.code, avatarUpdatedAt: avatars.updatedAt })
    .from(members)
    .leftJoin(avatars, eq(members.id, avatars.memberId))
    .where(and(eq(members.clubId, user.clubId), eq(members.status, "ACTIVE"),
      showOtherBalances ? undefined : user.memberId ? eq(members.id, user.memberId) : sql`false`));

  const chargeMap = new Map(priorCharges.map((row) => [row.memberId, Number(row.amount)]));
  const currentCharges = await readBalanceCharges(user.clubId, memberRows.map(m => m.id),
    period, period, nextMonth, currentMonth);
  const estimated = new Set<string>();
  for (const charge of currentCharges) {
    if (getBalanceReportMonth(charge.chargeDate, charge.reportNextMonthSnapshot) > period) continue;
    chargeMap.set(charge.memberId, (chargeMap.get(charge.memberId) ?? 0) + charge.totalAmount);
    if (charge.estimated) estimated.add(charge.memberId);
  }
  const paymentMap = new Map(paymentSums.map((row) => [row.memberId, Number(row.amount)]));
  const balances = memberRows.map((member) => ({
    ...member,
    paid: paymentMap.get(member.id) ?? 0,
    charged: chargeMap.get(member.id) ?? 0,
    balance: (paymentMap.get(member.id) ?? 0) - (chargeMap.get(member.id) ?? 0),
  }));
  const { remaining: totalDebt } = summarizeBalancePeriodPayments(balances);
  const ownBalance = balances.find((row) => row.id === user.memberId);

  const recent = showTransactions ? await db
    .select({
      id: fundTransactions.id,
      direction: fundTransactions.direction,
      kind: fundTransactions.kind,
      amount: fundTransactions.amount,
      date: fundTransactions.transactionDate,
      note: fundTransactions.note,
      memberId: fundTransactions.memberId,
      memberName: members.fullName,
      avatarUpdatedAt: avatars.updatedAt,
      categoryName: fundCategories.name,
    })
    .from(fundTransactions)
    .leftJoin(members, eq(fundTransactions.memberId, members.id))
    .leftJoin(avatars, eq(fundTransactions.memberId, avatars.memberId))
    .leftJoin(fundCategories, eq(fundTransactions.categoryId, fundCategories.id))
    .where(and(eq(fundTransactions.clubId, user.clubId), isNull(fundTransactions.deletedAt)))
    .orderBy(desc(fundTransactions.transactionDate), desc(fundTransactions.createdAt))
    .limit(6) : [];

  const monthlyTypes = showTypes ? await db
    .select({
      name: chargeTypes.name,
      amount: chargeTypes.defaultAmount,
      color: chargeTypes.color,
      iconName: chargeTypes.iconName,
    })
    .from(chargeTypes)
    .where(and(eq(chargeTypes.clubId, user.clubId), eq(chargeTypes.isActive, true)))
    .limit(4) : [];

  const upcoming = showMatches ? await db.select({
    id: matches.id, playedOn: matches.playedOn, note: matches.note, metrics: matchTeamVersions.metrics,
  }).from(matches)
    .leftJoin(matchTeamVersions, and(eq(matchTeamVersions.matchId, matches.id), eq(matchTeamVersions.status, "CONFIRMED")))
    .where(and(eq(matches.clubId, user.clubId), isNull(matches.deletedAt), isNull(matches.hiddenAt), gte(matches.playedOn, today)))
    .orderBy(asc(matches.playedOn), asc(matches.createdAt)) : [];
  const next = upcoming.find(match => !hasRecordedMatchResult(match.metrics));
  const lifecycle = next ? await getMatchLifecycle(next.id, user.clubId) : null;
  const voteOpen = lifecycle && !isMatchRsvpClosed(lifecycle);
  const participants = next ? await db.select({ memberId: matchParticipants.memberId, keeper: matchParticipants.goalkeeperAvailable })
    .from(matchParticipants).where(eq(matchParticipants.matchId, next.id)) : [];
  const registration = participants.find(row => user.memberId && row.memberId === user.memberId);
  const [vote] = next && user.memberId && ownBalance ? await db.select({ status: matchRsvps.status })
    .from(matchRsvps).where(and(eq(matchRsvps.memberId, user.memberId), eq(matchRsvps.matchId, next.id))).limit(1) : [];
  const declined = !registration && vote?.status === "NOT_GOING";
  const canReport = showOtherBalances || Boolean(user.memberId);

  const [latestMatch] = showMatches && (viewTeams || manageTeams) ? await db.select({
    id: matches.id,
    playedOn: matches.playedOn,
    note: matches.note,
    versionId: matchTeamVersions.id,
    metrics: matchTeamVersions.metrics,
  })
    .from(matches)
    .innerJoin(matchTeamVersions, and(
      eq(matchTeamVersions.matchId, matches.id),
      eq(matchTeamVersions.status, "CONFIRMED"),
    ))
    .where(and(
      eq(matches.clubId, user.clubId),
      isNull(matches.deletedAt),
      isNull(matches.hiddenAt),
      lte(matches.playedOn, today),
      next ? sql`${matches.id} <> ${next.id}` : undefined,
    ))
    .orderBy(desc(matches.playedOn), desc(matches.createdAt))
    .limit(1) : [];

  const latestTeams = latestMatch
    ? await db.select({
      id: matchTeams.id,
      name: matchTeams.name,
      memberCount: matchTeams.memberCount,
      teamIndex: matchTeams.teamIndex,
      color: matchTeams.color,
    }).from(matchTeams)
      .where(eq(matchTeams.versionId, latestMatch.versionId))
      .orderBy(matchTeams.teamIndex)
    : [];

  const latestPlacements = latestMatch ? metricNumberRecord(latestMatch.metrics, "placements") : {};
  const latestChargeQuantities = latestMatch ? metricNumberRecord(latestMatch.metrics, "penaltyQuantities") : {};
  const latestResultChargeTypeId = latestMatch ? getMatchResultChargeTypeId(latestMatch.metrics) : null;
  const [latestResultChargeType] = latestResultChargeTypeId
    ? await db.select({
      id: chargeTypes.id,
      name: chargeTypes.name,
      iconName: chargeTypes.iconName,
      color: chargeTypes.color,
      reportAsIcon: chargeTypes.reportAsIcon,
    }).from(chargeTypes)
      .where(and(eq(chargeTypes.id, latestResultChargeTypeId), eq(chargeTypes.clubId, user.clubId)))
      .limit(1)
    : [];

  const income = Number(fundSummary?.income ?? 0);
  const expense = Number(fundSummary?.expense ?? 0);

  return (
    <>
      <SeedVoteReturn />
      <PageHeader
        eyebrow={formatLongDate()}
        action={myFund ? <Link className="button secondary" href="/my-fund"><Icon name="wallet" /> Quỹ của tôi</Link> : undefined}
        title={`Chào ${user.displayName.trim() || "bạn"}!`}
        description={showClubBalance ? "Tình hình quỹ và hoạt động của đội." : "Thông tin cá nhân và hoạt động của đội."}
      />

      <section className="hero-balance">
        <div>
          <span>{showClubBalance ? "Số dư quỹ hiện tại" : "Số dư của bạn"}</span>
          <strong>{showClubBalance ? formatMoney(income - expense) : user.memberId ? formatMoney(ownBalance?.balance ?? 0) : "—"}</strong>
          <small>Cập nhật đến {formatDate(today)}{!showClubBalance && ownBalance && estimated.has(ownBalance.id) && " · gồm dự kiến"}</small>
        </div>
        <div className="hero-mark"><Icon name="futbol" /></div>
        {showClubBalance && canReport ? (
          <Link className="button secondary dashboard-report" href="/reports?tab=balances">Xem báo cáo →</Link>
        ) : !showClubBalance && user.memberId ? (
          <div className="hero-breakdown">
            <div><span>Đã nộp</span><strong>{formatMoney(ownBalance?.paid ?? 0)}</strong></div>
            <div><span>Phải đóng</span><strong>{formatMoney(ownBalance?.charged ?? 0)}</strong></div>
          </div>
        ) : !showClubBalance ? <div className="hero-breakdown">Chưa liên kết thành viên</div> : null}
      </section>

      {(showTransactions || showOtherBalances) && <section className="stat-grid" aria-label="Tình hình quỹ">
        {showTransactions && <>
          <article className="stat-card">
            <span className="stat-icon green"><Icon name="money-bill-wave" /></span>
            <div><small>Thu tháng này</small><strong className="money-in">+{formatMoney(Number(fundSummary?.monthIncome ?? 0))}</strong></div>
          </article>
          <article className="stat-card">
            <span className="stat-icon orange"><Icon name="transactions" /></span>
            <div><small>Chi tháng này</small><strong className="money-out">−{formatMoney(Number(fundSummary?.monthExpense ?? 0))}</strong></div>
          </article>
        </>}
        {showOtherBalances && <article className="stat-card">
          <span className="stat-icon red"><Icon name="triangle-exclamation" /></span>
          <div><small>Công nợ đến hết kỳ hiện tại</small><strong>{formatMoney(totalDebt)}</strong><span>{balances.filter(row => row.balance < 0).length} người còn nợ{estimated.size > 0 && " · gồm dự kiến"}</span></div>
        </article>}
      </section>}

      <section className="dashboard-columns">
        {showMatches && <div className="dashboard-games">
          <article className="panel dashboard-next">
            <span className="eyebrow">{next?.playedOn === today ? "Trận hôm nay" : "Trận sắp tới"}</span>
            {next ? <>
              <h2>{formatDate(next.playedOn)}</h2>
              {next.note && <p>{next.note}</p>}
              <p>{participants.length} người tham gia · {participants.filter(row => row.keeper).length} có thể làm GK</p>
              {ownBalance && <p className="dashboard-response">{registration ? "Bạn đã đăng ký tham gia" : declined ? "Bạn đã chọn không tham gia" : voteOpen ? "Bạn chưa bình chọn" : "Bình chọn đã đóng"}</p>}
              {voteOpen && ownBalance && (
                <DashboardVote key={`${next.id}-${registration?.keeper}-${declined}`} action={setMyMatchRsvpAction}
                  matchId={next.id} initial={registration ? "GOING" : declined ? "NOT_GOING" : null} keeper={!!registration?.keeper} />
              )}
              <div className="dashboard-next-links">
                <Link className="text-link" href={`/matches/${next.id}`}>Chi tiết trận →</Link>
                <Link className="text-link" href={`/matches?rsvp=${next.id}`}>Xem bình chọn →</Link>
              </div>
            </> : <><p>Chưa có lịch thi đấu mới.</p><Link className="text-link" href="/matches">Xem các trận đấu →</Link></>}
          </article>
        {latestMatch && (
          <article className="panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">Trận đấu gần nhất</span>
                <h2>{latestMatch.note || `Trận ngày ${formatDate(latestMatch.playedOn)}`}</h2>
              </div>
              <Link href={`/matches/${latestMatch.id}`} className="text-link">Xem chi tiết →</Link>
            </div>

            <div className="activity-list">
              {latestTeams.map((team) => {
                const place = latestPlacements[team.name] ?? null;
                const quantity = latestChargeQuantities[team.name] ?? 0;
                const teamColor = team.color ?? undefined;
                return (
                  <div className="activity-item" key={team.id}>
                    <span
                      className="activity-icon"
                      style={{
                        color: teamColor,
                        backgroundColor: teamColor ? `${teamColor}18` : undefined,
                      }}
                    >
                      <Icon name="people-group" />
                    </span>
                    <div>
                      <strong>{team.name}</strong>
                      <small>{team.memberCount} cầu thủ · {place ? `Hạng ${place}` : "Chưa ghi kết quả"}</small>
                    </div>
                    <b>
                      {latestResultChargeType ? (
                        latestResultChargeType.reportAsIcon ? (
                          quantity > 0 ? (
                            <span
                              className="icon-count"
                              style={{ color: latestResultChargeType.color ?? undefined }}
                              title={`${latestResultChargeType.name} · ${quantity} lần`}
                            >
                              {Array.from({ length: quantity }, (_, index) => (
                                <Icon name={latestResultChargeType.iconName} key={index} />
                              ))}
                            </span>
                          ) : (
                            <span>0</span>
                          )
                        ) : (
                          <span>{latestResultChargeType.name}: {quantity} lần</span>
                        )
                      ) : place ? (
                        <span>Chưa cấu hình loại thu</span>
                      ) : (
                        <span>—</span>
                      )}
                    </b>
                  </div>
                );
              })}
              {!latestTeams.length && <p className="muted">Trận gần nhất chưa có đội hình đã xác nhận.</p>}
            </div>
          </article>
        )}
        </div>}
        {showTransactions && <article className="panel">
          <div className="panel-heading">
            <div><span className="eyebrow">Dòng tiền</span><h2>Giao dịch gần đây</h2></div>
            <Link href="/transactions" className="text-link">Xem tất cả →</Link>
          </div>
          <div className="activity-list">
            {recent.map((item) => (
              <div className="activity-item" key={item.id}>
                <span className={`activity-icon ${item.direction === "IN" ? "in" : "out"}`}>
                  <Icon name={item.direction === "IN" ? "money-bill-wave" : "transactions"} />
                </span>
                {item.memberName && item.memberId ? <MemberIdentity memberId={item.memberId} name={item.memberName} avatarVersion={item.avatarUpdatedAt} secondary={`${item.note || item.categoryName || "Không có ghi chú"} · ${formatDate(item.date)}`} compact /> : <div><strong>{item.categoryName ?? (item.direction === "IN" ? "Khoản thu" : "Khoản chi")}</strong><small>{item.note || item.categoryName || "Không có ghi chú"} · {formatDate(item.date)}</small></div>}
                <b className={item.direction === "IN" ? "money-in" : "money-out"}>
                  {item.direction === "IN" ? "+" : "-"}{formatMoney(item.amount)}
                </b>
              </div>
            ))}
            {!recent.length && <p className="muted">Chưa có giao dịch nào.</p>}
          </div>
        </article>}

        {(showOtherBalances || (showClubBalance && user.memberId)) && <article className="panel">
          <div className="panel-heading">
            <div><span className="eyebrow">Công nợ</span><h2>{showOtherBalances ? "Thành viên còn nợ nhiều nhất" : "Số dư của bạn"}</h2></div>
            {(showOtherBalances || user.memberId) && <Link href="/reports?tab=balances" className="text-link">Xem theo kỳ →</Link>}
          </div>
          {showOtherBalances ? (
            <div className="debt-list">
              {balances.filter((row) => row.balance < 0).sort((a, b) => a.balance - b.balance).slice(0, 6).map((row) => (
                <div key={row.id}>
                  <MemberIdentity memberId={row.id} name={row.name} avatarVersion={row.avatarUpdatedAt} compact />
                  <b>{formatMoney(-row.balance)}{estimated.has(row.id) && " · Dự kiến"}</b>
                </div>
              ))}
              {!balances.some((row) => row.balance < 0) && <p className="muted">Không có thành viên đang nợ.</p>}
            </div>
          ) : (
            <div className="own-balance">
              <span className={`balance-pill ${(ownBalance?.balance ?? 0) < 0 ? "debt" : "credit"}`}>
                {(ownBalance?.balance ?? 0) < 0 ? "Còn nợ" : "Số dư"}
              </span>
              <strong>{formatMoney(Math.abs(ownBalance?.balance ?? 0))}</strong>
              {ownBalance && estimated.has(ownBalance.id) && <small>Gồm khoản dự kiến</small>}
              <p>Bạn chỉ được xem công nợ cá nhân.</p>
            </div>
          )}
        </article>}
      </section>

      {monthlyTypes.length > 0 && <section className="type-strip">
        {monthlyTypes.map((type) => (
          <article key={type.name}>
            <span style={{ backgroundColor: type.color ? `${type.color}18` : undefined, color: type.color ?? undefined }}><Icon name={type.iconName} /></span>
            <div><small>{type.name}</small><strong>{formatMoney(type.amount)}</strong></div>
          </article>
        ))}
      </section>}
    </>
  );
}
