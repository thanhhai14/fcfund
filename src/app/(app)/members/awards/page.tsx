import { and, desc, eq, gte, isNull, lte, ne } from "drizzle-orm";
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CompactMonthInput } from "@/components/collection-controls";
import { Icon } from "@/components/icon";
import { MemberIdentity } from "@/components/member-identity";
import { PendingButton } from "@/components/mutation-form";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db";
import { avatars, matches, memberMatchStats as stats, members } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { PERMISSIONS } from "@/lib/constants";
import { FORM_SCORE_MIN_SAMPLE } from "@/lib/form-score";
import { todayInTimezone } from "@/lib/format";
import { calendarMonth } from "@/lib/match-calendar";
import { monthlyAwards } from "@/lib/monthly-awards";
import { can } from "@/lib/permissions";
import "../awards.css";

export const metadata = { title: "Bảng vinh danh tháng" };

export default async function AwardsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireUser();
  if (!(await can(PERMISSIONS.MEMBERS_VIEW))) redirect("/dashboard");
  if (!(await can(PERMISSIONS.MATCH_FORM_REPORT_VIEW))) redirect("/members");
  const requested = (await searchParams).month;
  const today = todayInTimezone();
  const month = typeof requested === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(requested)
    ? requested : today.slice(0, 7);
  const { days } = calendarMonth(month);
  const rows = await db.select({
    id: members.id, name: members.fullName, avatar: avatars.updatedAt,
    matchId: stats.matchId, placement: stats.placement, score: stats.placementScore, result: stats.result,
  }).from(stats)
    .innerJoin(matches, and(eq(matches.id, stats.matchId), eq(matches.clubId, user.clubId)))
    .innerJoin(members, and(eq(members.id, stats.memberId), eq(members.clubId, user.clubId)))
    .leftJoin(avatars, eq(avatars.memberId, members.id))
    .where(and(eq(stats.clubId, user.clubId), eq(stats.source, "RECORDED"), ne(stats.result, "UNRANKED"),
      isNull(matches.hiddenAt), isNull(matches.deletedAt), gte(stats.playedOn, days[0]),
      lte(stats.playedOn, days[days.length - 1]), lte(stats.playedOn, today)))
    .orderBy(desc(stats.playedOn), desc(matches.createdAt), desc(stats.matchId));
  const awards = monthlyAwards(rows);
  const groups = [
    { key: "first", icon: "trophy", title: "Nhiều lần hạng nhất", unit: "lần", hint: "Số lần đạt hạng nhất, kể cả đồng hạng." },
    { key: "played", icon: "calendar-check", title: "Chuyên cần", unit: "trận", hint: "Số trận đã thi đấu có kết quả." },
    { key: "form", icon: "bolt", title: "Phong độ cao nhất", unit: "điểm", hint: `Tối đa 10 trận gần nhất trong tháng, tối thiểu ${FORM_SCORE_MIN_SAMPLE} trận.` },
    { key: "best", icon: "medal", title: "Chuỗi thắng dài nhất", unit: "trận", hint: "Số trận thắng liên tiếp trong các trận đã tham gia." },
  ] as const;
  return <>
    <PageHeader eyebrow="Thành viên" title="Bảng vinh danh tháng"
      action={<Link className="button secondary" href="/members">Thành viên</Link>} />
    <section className="panel award-period">
      <div><h2>Tháng {month.slice(5)}/{month.slice(0,4)}</h2>
        <small>{new Set(rows.map(r => r.matchId)).size} trận · {awards.count} cầu thủ</small></div>
      <div className="month-controls">
        <Link href={"/members/awards?month=" + calendarMonth(month, -1).month} aria-label="Tháng trước">‹</Link>
        <Form action="/members/awards">
          <CompactMonthInput key={month} name="month" value={month} label="Chọn tháng vinh danh" />
          <PendingButton className="button small report-view-button" pendingLabel="Đang tải…">Xem</PendingButton>
        </Form>
        <Link href={"/members/awards?month=" + calendarMonth(month, 1).month} aria-label="Tháng sau">›</Link>
      </div>
    </section>
    {!rows.length ? <p className="panel collection-empty">Tháng này chưa có trận thường được ghi nhận kết quả.</p> : <>
      <div className="award-grid">
        {groups.map(group => <section key={group.key} className="panel award-card">
          <h2><Icon name={group.icon} /> {group.title}</h2>
          <p>{group.hint}</p>
          {awards[group.key].map(player => <Link key={player.id} className="award-row" data-rank={player.rank}
            href={"/members/" + player.id + "?tab=stats"} prefetch={false}>
            <span aria-label={"Hạng " + player.rank}>{player.rank}</span>
            <MemberIdentity compact memberId={player.id} name={player.name} avatarVersion={player.avatar}
              secondary={group.key === "played" ? undefined : player.played + " trận đã đấu"} />
            <b>{player.value.toLocaleString("vi-VN")} {group.unit}</b>
          </Link>)}
          {!awards[group.key].length && <p>Chưa có cầu thủ đạt điều kiện.</p>}
        </section>)}
      </div>
      <p className="muted">Hiển thị 3 vị trí đầu, bằng thành tích thì cùng hạng. Chỉ tính trận thường có kết quả được ghi nhận trực tiếp trong tháng, không tính giải đấu hay trận đã ẩn.</p>
    </>}
  </>;
}
