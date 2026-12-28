import Link from "next/link";
import { Icon } from "@/components/icon";
import { MemberIdentity } from "@/components/member-identity";
import { formatDate } from "@/lib/format";
import { matchSeedLabel } from "@/lib/seed-tier";
import { performanceData } from "./performance-data";
import { SettingsGroup } from "@/components/settings-group";
import "./performance.css";

export function ProfileTabs({ id, stats = false }: { id: string; stats?: boolean }) {
  return <nav className="profile-tabs" aria-label="Thông tin cầu thủ">
    <Link href={`/members/${id}`} aria-current={!stats ? "page" : undefined}><Icon name="user" /> Hồ sơ</Link>
    <Link href={`/members/${id}?tab=stats`} prefetch={false} aria-current={stats ? "page" : undefined}><Icon name="chart" /> Thống kê</Link>
  </nav>;
}

function percent(value: number, total: number) {
  return total ? Math.round(value * 1000 / total) / 10 + "%" : "—";
}

type Summary = Awaited<ReturnType<typeof performanceData>>;

function Trend({ months }: Pick<Summary, "months">) {
  const points = months.flatMap(({ score }, i) => score === null ? [] : [{ x: 25 + i * 50, y: 110 - score, score }]);
  return <section className="panel">
    <h2>Phong độ 6 tháng</h2>
    {points.length ? <>
      <svg className="form-trend" viewBox="0 0 300 120" aria-hidden="true">
        {[10,35,60,85,110].map(y => <line key={y} x1="0" y1={y} x2="300" y2={y} stroke="var(--line)" />)}
        <polyline fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" points={points.map(p => p.x + "," + p.y).join(" ")} />
        {points.map(({ x,y }) => <circle key={x} cx={x} cy={y} r="4" fill="currentColor" />)}
      </svg>
      <div className="trend-labels">{months.map(m => <div key={m.month}>
        <small>{m.month.slice(5)}/{m.month.slice(2,4)}</small>
        <b>{m.score ?? "—"}</b><small>{m.count} trận</small>
      </div>)}</div>
      <p>Điểm cuối tháng dựa trên tối đa 10 trận gần nhất. Tháng hiện tại tính đến hôm nay. Tháng không đá giữ điểm trước đó.</p>
    </> : <p>Chưa có dữ liệu phong độ.</p>}
  </section>;
}

function PairList({ rows, rival = false }: { rows: NonNullable<Summary["pairs"]>["partners"]; rival?: boolean }) {
  return <section className="panel">
    <h2>{rival ? "Đối thủ khó chịu" : "Đồng đội ăn ý"}</h2>
    <p>{rival ? "Tỷ lệ thua khi khác đội. Thắng, hòa, thua dựa trên thứ hạng cuối buổi: cao hơn, bằng hoặc thấp hơn đối thủ." :
      "Tỷ lệ cùng đạt hạng nhất khi chung đội."} Tối thiểu 3 trận có kết quả và đội hình đã chốt.</p>
    {!rows.length && <p>Chưa có cầu thủ đủ 3 trận.</p>}
    {rows.map(row => <div className="performance-row" key={row.memberId}>
      <MemberIdentity compact memberId={row.memberId} name={row.name} avatarVersion={row.avatar}
        secondary={rival ? `${row.played} trận · Thắng ${row.higher} · Hòa ${row.equal} · Thua ${row.lower}` : `${row.won} lần hạng nhất / ${row.played} trận`} />
      <b>{percent(rival ? row.lower : row.won, row.played)}</b>
    </div>)}
  </section>;
}

export async function Performance({ clubId, memberId, mayViewCharges }: {
  clubId: string; memberId: string; mayViewCharges: boolean;
}) {
  const data = await performanceData(clubId, memberId, mayViewCharges);
  const { recent, score, career, pairs, attendance, tiers, tournamentsPlayed } = data;
  const unranked = career.matchCount - career.placementCounts.reduce((sum, count) => sum + count, 0);
  return <div className="performance">
    <section className="panel performance-wide">
      <div className="performance-title">
        <h2>{recent.length ? `${recent.length} trận gần nhất` : "Phong độ gần đây"}</h2>
        {score !== null && <b>{score} / 100 điểm</b>}
      </div>
      {recent.length ? <>
        <div className="recent-games">{recent.map(event => {
          const team = data.teams.get(event.matchId);
          const content = <>
            <b>{event.result === "WIN" ? "Thắng" : "Thua"}{event.inferred ? "*" : ""}</b>
            <span>{event.placement ? `${team?.tied ? "Đồng hạng" : "Hạng"} ${event.placement}` : "Chưa có hạng"}</span>
            {team && <span>{team.team}</span>}
            <small>{formatDate(event.playedOn)}</small>
          </>;
          const className = event.result === "WIN" ? "game-win" : "game-loss";
          return data.canMatch ? <Link key={event.matchId} className={className} href={`/matches/${event.matchId}`}>{content}</Link>
            : <div key={event.matchId} className={className}>{content}</div>;
        })}</div>
        <div className="performance-kpis">
          <span>Tỷ lệ thắng <b>{percent(data.wins, recent.length)}</b></span>
          <span>Thắng / Thua <b>{data.wins} / {recent.length - data.wins}</b></span>
          <span>Hạng nhất <b>{data.first} lần</b></span>
          <span>Chuỗi thắng dài nhất <b>{data.winRun} trận</b></span>
          <span>Chuỗi thua dài nhất <b>{data.lossRun} trận</b></span>
        </div>
        <p>Mới nhất trước.{data.canMatch && " Chọn trận để xem chi tiết."} {recent.some(e => e.inferred) && "* Kết quả suy ra từ khoản phạt lịch sử, không tự gán hạng."}</p>
      </> : <p>Chưa có trận để tính phong độ.</p>}
    </section>
    <section className="panel">
      <h2>Thứ hạng · {career.matchCount} trận có kết quả</h2>
      {career.placementCounts.map((count,i) => <div className="placement-bar" key={i}>
        <span>Hạng {i+1}</span><progress max={career.matchCount || 1} value={count} aria-label={`Hạng ${i+1}`} />
        <b>{count}</b><span>{percent(count, career.matchCount)}</span>
      </div>)}
      {unranked > 0 && <p>{unranked} trận có kết quả nhưng chưa có thứ hạng.</p>}
      {!career.matchCount && <p>Chưa ghi nhận kết quả thi đấu.</p>}
      {attendance && <div className="performance-row"><span>Tham gia / số trận CLB đến nay</span><b>{attendance.count}/{attendance.total} · {percent(attendance.count, attendance.total)}</b></div>}
      {data.medals !== undefined && <div className="performance-row"><span>Huân chương theo trận</span><b>{data.medals} lần</b></div>}
    </section>
    <Trend months={data.months} />
    {pairs && <><PairList rows={pairs.partners} /><PairList rows={pairs.rivals} rival /></>}
    {tiers && <SettingsGroup title="Tier theo trận" icon="star"
      description={tiers.length ? tiers.length + " trận · Gần nhất: " + matchSeedLabel(tiers[0].tier!) : "Chưa có Tier theo trận"}>
      <div className="tier-history">
        {tiers.map(row => <Link className="performance-row" data-seed-tier={row.tier?.replace("TIER_", "")} key={row.id} href={`/matches/${row.id}`}>
          <span>{formatDate(row.date)}</span><b>{matchSeedLabel(row.tier!)}</b>
        </Link>)}
      </div>
    </SettingsGroup>}
    {tournamentsPlayed && <section className="panel"><h2>Giải đấu</h2><p>Thống kê riêng, không cộng vào phong độ trận thường.</p>
      {!tournamentsPlayed.length && <p>Chưa tham gia giải có đội hình đã chốt.</p>}
      {tournamentsPlayed.map(({ id, title, date, player, champion }) => <Link className="performance-row" key={id} href={`/tournaments/${id}`}>
        <div><strong>{title}</strong><small>{formatDate(date)} · {player.team}{champion && " · Vô địch"}</small>
          <small>{player.goals} bàn · {player.assists} kiến tạo · {player.yellow} thẻ vàng · {player.red} thẻ đỏ</small></div>
        <span aria-hidden="true">→</span>
      </Link>)}
    </section>}
  </div>;
}
