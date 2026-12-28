import { and, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { avatars, fundTransactions, memberCharges, memberProfiles, members, users } from "@/db/schema";
import "./awards.css";
import { PageHeader } from "@/components/page-header";
import { Disclosure } from "@/components/disclosure";
import { Icon } from "@/components/icon";
import { MutationForm, SubmitButton } from "@/components/mutation-form";
import { createMemberAction } from "../mutations";
import { can, canManageDefaultSeeds } from "@/lib/permissions";
import { PERMISSIONS, ROLE_LABELS } from "@/lib/constants";
import { todayInTimezone } from "@/lib/format";
import { requireUser } from "@/lib/auth";
import { MembersCollection } from "@/components/members-collection";
import { getMatchFormStats, getMembersCareerStats } from "@/lib/match-form-stats";

export const metadata = { title: "Thành viên" };

export default async function MembersPage() {
  const currentUser = await requireUser();
  if (!(await can(PERMISSIONS.MEMBERS_VIEW))) redirect("/dashboard");
  const [canManage, canViewForm, canManageSeeds] = await Promise.all([
    can(PERMISSIONS.MEMBERS_MANAGE),
    can(PERMISSIONS.MATCH_FORM_REPORT_VIEW),
    canManageDefaultSeeds(currentUser.role),
  ]);

  const rows = await db
    .select({
      id: members.id,
      code: members.code,
      name: members.fullName,
      phone: members.phone,
      status: members.status,
      role: users.role,
      hasAccount: sql<boolean>`${users.id} IS NOT NULL`,
      avatarUpdatedAt: avatars.updatedAt,
      bio: memberProfiles.bio,
      nickname: memberProfiles.nickname,
      preferredPosition: memberProfiles.preferredPosition,
      desiredPositions: memberProfiles.desiredPositions,
      playerStrength: memberProfiles.playerStrength,
      preferredFoot: memberProfiles.preferredFoot,
      shirtNumber: memberProfiles.shirtNumber,
    })
    .from(members)
    .leftJoin(users, eq(members.id, users.memberId))
    .leftJoin(avatars, eq(members.id, avatars.memberId))
    .leftJoin(memberProfiles, eq(members.id, memberProfiles.memberId))
    .where(eq(members.clubId, currentUser.clubId))
    .orderBy(members.status, members.fullName);

  const showBalances = await can(PERMISSIONS.OTHER_MEMBER_BALANCES_VIEW);
  const ownOnly = !showBalances && currentUser.memberId
    && (await can(PERMISSIONS.CHARGES_VIEW_ALL) || await can(PERMISSIONS.CHARGES_VIEW_OWN))
    && (await can(PERMISSIONS.PAYMENTS_VIEW_ALL) || await can(PERMISSIONS.PAYMENTS_VIEW_OWN))
    ? currentUser.memberId : null;
  const charges = showBalances || ownOnly ? await db
    .select({
      memberId: memberCharges.memberId,
      amount: sql<string>`COALESCE(SUM(${memberCharges.totalAmount}), 0)`,
    })
    .from(memberCharges)
    .where(and(eq(memberCharges.clubId, currentUser.clubId), isNull(memberCharges.deletedAt),
      ownOnly ? eq(memberCharges.memberId, ownOnly) : undefined))
    .groupBy(memberCharges.memberId) : [];
  const payments = showBalances || ownOnly ? await db
    .select({
      memberId: fundTransactions.memberId,
      amount: sql<string>`COALESCE(SUM(${fundTransactions.amount}), 0)`,
    })
    .from(fundTransactions)
    .where(and(
      eq(fundTransactions.clubId, currentUser.clubId),
      eq(fundTransactions.kind, "MEMBER_PAYMENT"),
      isNull(fundTransactions.deletedAt),
      ownOnly ? eq(fundTransactions.memberId, ownOnly) : undefined,
    ))
    .groupBy(fundTransactions.memberId) : [];
  const chargeMap = new Map(charges.map((row) => [row.memberId, Number(row.amount)]));
  const paymentMap = new Map(payments.map((row) => [row.memberId, Number(row.amount)]));
  const [formStats, careerStats] = canViewForm
    ? await Promise.all([getMatchFormStats({
      clubId: currentUser.clubId,
      playedOn: "9999-12-31",
      memberIds: rows.map((row) => row.id),
      lookbackMatches: 10,
    }), getMembersCareerStats({ clubId: currentUser.clubId, memberIds: rows.map((row) => row.id) })])
    : [new Map(), new Map()];
  const activeRows = rows.filter((row) => row.status === "ACTIVE");
  const activeCount = activeRows.length;

  return (
    <>
      <PageHeader
        className="members-page-header"
        eyebrow="Đội hình"
        title="Thành viên"
        description={`${activeCount} thành viên đang hoạt động`}
        action={canManage || canManageSeeds || canViewForm ? (
          <div className="member-header-actions">
          {canViewForm && <Link className="button secondary award-entry" href="/members/awards"><Icon name="trophy" /> Vinh danh tháng</Link>}
          {canManageSeeds && <Link className="button secondary" href="/members/seed-defaults"><Icon name="star" /> Hạt giống</Link>}
          {canManage && <Disclosure label={<><Icon name="plus" /><span>Thêm thành viên</span></>} className="action-disclosure">
            <MutationForm action={createMemberAction} className="form-grid">
              <label>Mã thành viên<input name="code" placeholder="VD: TV025" /></label>
              <label>Họ và tên<input name="fullName" required placeholder="Nguyễn Văn A" /></label>
              <label>Số điện thoại<input name="phone" inputMode="numeric" pattern="[0-9]*" required placeholder="0901234567" /></label>
              <label>Ngày tham gia<input name="joinedOn" type="date" defaultValue={todayInTimezone()} /></label>
              <label>Vai trò tài khoản<select name="role"><option value="MEMBER">Thành viên</option><option value="ORGANIZER">Người tổ chức</option><option value="TREASURER">Thủ quỹ</option></select></label>
              <label className="check-field"><input name="createAccount" type="checkbox" /> Tạo và liên kết tài khoản đăng nhập</label>
              <label className="full">Ghi chú<textarea name="note" rows={2} /></label>
              <div className="form-actions full"><SubmitButton>Tạo thành viên</SubmitButton></div>
            </MutationForm>
          </Disclosure>}
          </div>
        ) : undefined}
      />

      <div className="summary-line member-summary">
        <span><strong>{activeCount}</strong> đang hoạt động</span>
        <span><strong>{activeRows.filter((row) => row.hasAccount).length}</strong> tài khoản</span>
        {showBalances && <span><strong>{activeRows.filter((row) => (paymentMap.get(row.id) ?? 0) - (chargeMap.get(row.id) ?? 0) < 0).length}</strong> còn nợ</span>}
        {canViewForm && <Link className="award-entry" href="/members/awards"><Icon name="trophy" /> Vinh danh tháng</Link>}
      </div>

      <MembersCollection showBalances={showBalances} showForm={canViewForm} rows={rows.map((member) => ({
        id: member.id,
        code: member.code,
        name: member.name,
        phone: member.phone,
        status: member.status,
        hasAccount: member.hasAccount,
        accountLabel: member.hasAccount ? ROLE_LABELS[member.role!] : "Chưa tạo",
        balance: showBalances || member.id === ownOnly ? (paymentMap.get(member.id) ?? 0) - (chargeMap.get(member.id) ?? 0) : null,
        formScore: formStats.get(member.id)?.formScore ?? 5000,
        avatarVersion: member.avatarUpdatedAt?.getTime() ?? null,
        bio: member.bio,
        nickname: member.nickname,
        preferredPosition: member.preferredPosition,
        desiredPositions: member.desiredPositions ?? [],
        playerStrength: member.playerStrength,
        preferredFoot: member.preferredFoot,
        shirtNumber: member.shirtNumber,
        matchCount: careerStats.get(member.id)?.matchCount ?? 0,
        winCount: careerStats.get(member.id)?.winCount ?? 0,
        lossCount: careerStats.get(member.id)?.lossCount ?? 0,
        winRate: careerStats.get(member.id)?.winRate ?? null,
        placementCounts: careerStats.get(member.id)?.placementCounts ?? [],
      }))} />
    </>
  );
}
