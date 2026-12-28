import Link from "next/link";
import { Icon } from "./icon";
import { MemberAvatar } from "./member-identity";
import { PagePin } from "./page-pin";
import { ReportImageExporter } from "./report-image-exporter";
import { AwardControls, AwardShare } from "./award-controls";
import { awardData } from "@/lib/award-data";
import { awardPeriod, awardPlaces, type PeriodParams } from "@/lib/monthly-awards";
import { FORM_SCORE_MIN_SAMPLE } from "@/lib/form-score";
import { todayInTimezone } from "@/lib/format";

const groups = [
  { key: "first", icon: "trophy", title: "Nhà vô địch", unit: "lần", hint: "Số lần đạt hạng nhất, kể cả đồng hạng." },
  { key: "played", icon: "calendar-check", title: "Máy cày không nghỉ", unit: "trận", hint: "Số trận đã thi đấu có kết quả." },
  { key: "form", icon: "bolt", title: "Phong độ đỉnh cao", unit: "điểm", hint: `Tất cả trận trong kỳ, tối thiểu ${FORM_SCORE_MIN_SAMPLE} trận. Trận gần hơn có trọng số cao hơn.` },
  { key: "best", icon: "medal", title: "Chuỗi thắng dài nhất", unit: "trận", hint: "Số trận thắng liên tiếp trong các trận đã tham gia." },
  { key: "contribution", icon: "hand-holding-dollar", title: "Cống hiến", unit: "", hint: "Tổng số lần đóng góp quỹ khi thua trận." },
] as const;
type Group = typeof groups[number];
type Player = Awaited<ReturnType<typeof awardData>>["board"]["first"][number];

function Score({ player, group }: { player: Player; group: Group }) {
  if (group.key !== "contribution") return <b>{player.value.toLocaleString("vi-VN")} {group.unit}</b>;
  return <b className="honor-marks" aria-label={player.value + " lần phạt"}>
    {player.marks.map(mark => <span key={mark.typeId}><Icon name={mark.icon} color={mark.color ?? undefined} /> × {mark.quantity}</span>)}
  </b>;
}

// Keep the artwork self-contained: the PNG exporter copies cards without DOM IDs.
function Crown() {
  return <svg aria-hidden="true" className="honor-crown" viewBox="0 0 64 40" fill="none">
    <path d="M4 10 20 21 32 4 44 21 60 10 53 35 Q32 31 11 35Z" fill="#ffcc43" stroke="#fff3a3" strokeWidth="2" strokeLinejoin="round" />
    <path d="m4 10 16 11 -4 8Zm56 0L44 21l4 8ZM32 4v23l-16 2Z" fill="#fff3a3" />
    <path d="M32 4 48 29 32 27ZM4 10l12 19-6 2Zm56 0L48 29l6 2Z" fill="#e89912" />
    <path d="M10 30Q32 25 54 30L53 36Q32 32 11 36Z" fill="#c58a16" stroke="#ffed8b" strokeWidth="2" />
    <path d="M11 32Q32 27 53 32" stroke="#ffcc43" strokeWidth="2" />
    <path d="m32 14 4 6-4 6-4-6Z" fill="#a32163" stroke="#fffbce" strokeWidth="1.5" />
    <g fill="#fff3a3"><circle cx="4" cy="10" r="3" /><circle cx="32" cy="4" r="3.5" /><circle cx="60" cy="10" r="3" /></g>
    <path className="honor-glint" d="M14 26 19 17 24 18 18 28Z" fill="white" />
  </svg>;
}

function Wreath({ gold }: { gold: boolean }) {
  return <svg aria-hidden="true" className="honor-wreath" viewBox="-72 -72 144 144" fill="currentColor">
    {gold && <g className="honor-rays">
      {Array.from({ length: 24 }, (_, i) => <path key={i} transform={`rotate(${i * 15})`}
        d={i % 2 ? "M-1 -53 0 -61 1 -53Z" : "M-1.5 -53 0 -70 1.5 -53Z"} />)}
    </g>}
    {[1, -1].map(side => <g key={side} transform={`scale(${side} 1)`}>
      <path d="M-10 58Q-62 48-57-15" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {[0, 1, 2, 3, 4, 5].map(i => <path key={i} transform={`rotate(${-i * 14})`}
        d="M-57 1Q-70-3-68-15Q-58-10-57 1M-57 1Q-58-10-52-16Q-50-6-57 1" />)}
      <path d="M-57-13Q-59-24-48-34Q-48-23-57-13Z" />
      {gold && <path className="honor-spark" d="M-51-55Q-50-46-43-45Q-50-44-51-35Q-52-44-59-45Q-52-46-51-55Z" />}
    </g>)}
  </svg>;
}

function Entry({ player, group, podium, publicView, me }: {
  player: Player; group: Group; podium?: boolean; publicView: boolean; me: boolean;
}) {
  const { id, rank, name, avatar } = player;
  const portrait = <MemberAvatar memberId={publicView ? undefined : id} avatarVersion={avatar} size={podium ? 256 : 96}
    avatarUrl={publicView && avatar ? `/api/public-report/members/${id}/avatar?v=${avatar.getTime()}` : null} name={name} />;
  const badge = <span className="honor-rank" aria-label={"Hạng " + rank}>{!podium && rank === 1 && <Crown />}{rank}</span>;
  const content = <>
    {podium ? <span className="honor-medallion">
      <Wreath gold={rank === 1} />
      {portrait}
      {rank === 1 && <Crown />}
      {badge}
    </span> : <>{badge}{portrait}</>}
    <span className="honor-name">{name}{me && <small data-award-private="">Bạn</small>}</span>
    <Score group={group} player={player} />
  </>;
  const attrs = { className: podium ? "honor-winner" : "honor-row", "data-rank": rank };
  return publicView ? <div {...attrs}>{content}</div> :
    <Link {...attrs} data-award-me={me || undefined} href={"/members/" + id + "?tab=stats"} prefetch={false}>{content}</Link>;
}

export async function AwardBoard({ clubId, params, viewer, publicName, logo }: {
  clubId: string; params: PeriodParams; viewer?: string | null; publicName?: string; logo?: string | null;
}) {
  const publicView = publicName !== undefined;
  const range = awardPeriod(params, todayInTimezone());
  const { board, matchesPlayed } = await awardData(clubId, range.start, range.end, publicView);
  const summary = matchesPlayed + " trận · " + board.count + " cầu thủ";
  const choices = groups.map(g => ({ id: "honor-" + g.key, label: g.title }));
  return <>
    <PagePin>
      <header className="honor-heading">
        <div><span className="eyebrow">{publicName ?? "Thành viên"}</span><h1>Bảng Vinh Danh</h1></div>
        {!publicView && <Link className="button secondary" href="/members"><Icon name="users" /> Thành viên</Link>}
      </header>
      <section className="panel honor-period">
        <div className="honor-summary"><strong>{range.label}</strong><small>{summary}</small></div>
        <AwardControls key={range.query} range={range} path={publicView ? "/public/awards" : "/members/awards"} />
        <div className="honor-tools">
          <ReportImageExporter key={range.query} source="awards" sourceId="monthly-awards" awardChoices={choices}
            width={1120} disabled={!board.count} clubName={publicName} logoUrl={logo}
            title="Bảng Vinh Danh" subtitle={range.label + " · " + summary} filename={`vinh-danh-${range.from}-${range.to}.png`} />
          <AwardShare path={"/public/awards?" + range.query} />
        </div>
      </section>
      <nav className="honor-jump" aria-label="Đến hạng mục">{groups.map(g =>
        <a key={g.key} href={"#honor-" + g.key} aria-label={g.title} title={g.title}><Icon name={g.icon} /></a>)}</nav>
    </PagePin>
    <div className="award-grid" id="monthly-awards">
      {groups.map(group => {
        const { top, own, showOwn } = awardPlaces(board[group.key], viewer);
        const entry = (p: Player, podium = false) => <Entry key={p.id} group={group} player={p} podium={podium} publicView={publicView} me={viewer === p.id} />;
        return <section key={group.key} id={"honor-" + group.key} className="award-card">
          <div className="honor-stage">
            <h2><Icon name={group.icon} /> {group.title}</h2>
            <p>{group.hint}</p>
            {top.length > 0 && <div className="honor-podium">{top.slice(0, 3).map(p => entry(p, true))}</div>}
          </div>
          {!top.length && <p className="honor-empty">Chưa có cầu thủ đạt điều kiện.</p>}
          {top.length > 3 && <>
            <div className="honor-labels"><span>Hạng</span><span>Cầu thủ</span><span>Thành tích</span></div>
            <div className="honor-list">{top.slice(3).map(p => entry(p))}</div>
          </>}
          {showOwn && <div className="honor-own" data-award-private="">
            <strong>Vị trí của bạn</strong>
            {own ? entry(own) : <span>{group.key === "form" ? `Chưa đủ ${FORM_SCORE_MIN_SAMPLE} trận` : "Chưa có thành tích"}</span>}
          </div>}
        </section>;
      })}
    </div>
  </>;
}
