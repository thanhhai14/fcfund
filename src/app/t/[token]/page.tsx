/* eslint-disable @next/next/no-img-element */
import { ReportImageExporter } from "@/components/report-image-exporter";
import { ListViewport } from "@/components/list-viewport";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { tournamentView } from "@/lib/tournament-profiles";
import { publicCup } from "@/lib/public-tournament";
import { formatDate } from "@/lib/format";
import { getRequestOrigin } from "@/lib/request-origin";
import { cardNames, eligibility, formats, playersByTier, schedule, winner, type Fixture } from "@/lib/tournament";
import { SquadPlayerMeta } from "@/components/squad-player-meta";
import { tournamentStats } from "@/lib/tournament-stats";
import { MemberIdentity } from "@/components/member-identity";
import { CupDocument } from "@/components/cup-document";
import { TournamentHero } from "@/components/tournament-banner";
import { CaptainBadge, CupTeamName, cupTeamColorStyle } from "../../(app)/tournaments/team-name";
import { Viewer } from "./viewer";
import { PublicRoster } from "./roster";
import "../../(app)/tournaments/cup.css";
import "./public.css";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const cup = await publicCup((await params).token);
  const robots = { index: false, follow: false };
  if (!cup) return { robots, title: "Giải đấu không khả dụng" };
  const title = cup.title + " · " + cup.club;
  const description = formatDate(cup.date) + " · " + cup.t.rules.count + " đội · " + cup.playerCount +
    (cup.t.confirmed ? " cầu thủ · Đội hình và lịch đấu" : " cầu thủ · Đang chuẩn bị giải");
  const url = (await getRequestOrigin()) + "/t/" + cup.code;
  return { robots, title, description, referrer: "no-referrer",
    openGraph: { title, description, url, images: [url + "/opengraph-image?v=" + cup.revision] } };
}

export default async function PublicTournament({ params }: Props) {
  const cup = await publicCup((await params).token);
  if (!cup) notFound();
  const { code, revision } = cup;
  const { t, squadProfiles } = await tournamentView(cup.t, cup.clubId);
  const { games, tables, rounds, complete, champion } = schedule(t);
  const stats = tournamentStats(t);
  const names = new Map(stats.map(p => [p.id, p.name]));
  const played = games.filter(g => g.result);
  const upcoming = games.filter(g => !g.result && g.sides.every(s => s >= 0));
  const onField = played.filter(g => g.result?.forfeit === undefined);
  const goals = onField.reduce((sum, g) => sum + g.result!.goals.length, 0);
  const assets = "/api/public-tournaments/" + code + "/";
  const team = (i: number) => <CupTeamName team={t.teams[i]} index={i} />;
  function player(p: typeof stats[number], squad = false) {
    const src = p.avatar ? assets + p.teamIndex + "-" + p.position + "?v=" + revision + "-" + p.avatar : null;
    return <MemberIdentity preview compact name={p.name} avatarUrl={src}
      nameBadge={squad && t.teams[p.teamIndex].captainId === p.id && <CaptainBadge color={t.teams[p.teamIndex].color} index={p.teamIndex} />}
      secondary={squad ? <SquadPlayerMeta profile={squadProfiles[p.id]} keeper={p.keeper} /> : team(p.teamIndex)} />;
  }

  function match(g: Fixture) {
    const r = g.result;
    const win = winner(g);
    return <article key={g.id} className="cup-game">
      <div className="cup-line"><small>{g.group && g.group !== "Chung" ? "Bảng " + g.group + " · " : ""}{g.round}</small>
        <b>{r?.forfeit !== undefined ? "Xử thua 0–3" : r ? "Đã đấu" : g.sides.includes(-2) ? "Miễn vòng" : g.sides.includes(-1) ? "Chờ đội" : "Chưa đấu"}</b></div>
      {g.sides.map((s, i) => <div key={i} className={"cup-side" + (s >= 0 && s === win ? " won" : "")}>
        <span>{s >= 0 ? team(s) : g.labels[i]}</span><strong>{r?.score[i] ?? "–"}</strong>
      </div>)}
      {r?.pens && <small>Luân lưu: {r.pens.join(" – ")}</small>}
      {r && <details><summary>Chi tiết trận</summary>
        {r.forfeit !== undefined ? <p>{team(g.sides[r.forfeit])} bị xử thua 0–3. Không tính bàn cá nhân.</p> :
        g.sides.map((s, i) => <section key={s} className="public-events">
          {team(s)}
          <p>GK: {names.get(r.keepers[i])}</p>
          {r.goals.filter(a => a.side === i).map((a, j) => <p key={j}>Bàn {j+1}: {names.get(a.scorer)}
            {a.own ? " (phản lưới)" : a.assist ? " · Kiến tạo: " + names.get(a.assist) : ""}</p>)}
          {r.cards.filter(c => t.teams[s].players.some(p => p.id === c.player)).map((c,j) =>
            <p key={j}>{cardNames[c.kind]} · {names.get(c.player)}</p>)}
        </section>)}
      </details>}
    </article>;
  }

  const rankings = tables.map(({ group, rows }) => <article className="cup-tile cup-stack" key={group}>
    <h2>{group === "Chung" ? "Bảng xếp hạng" : "Bảng " + group}</h2>
    <ReportImageExporter cupPhoto source="table" title={group === "Chung" ? "Bảng xếp hạng" : "Bảng " + group} disabled={!rows.length} />
    <ListViewport className="data-table-wrap"><table className="data-table">
      <thead><tr>{["Hạng","Đội","Trận","T","H","B","BT","BB","HS","Fair Play","Điểm"].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={r.id}><td>{i+1}</td><td>{team(r.id)}</td>
        <td>{r.played}</td><td>{r.won}</td><td>{r.drawn}</td><td>{r.lost}</td><td>{r.gf}</td><td>{r.ga}</td>
        <td>{r.gd}</td><td>{r.fair}</td><td><strong>{r.points}</strong></td></tr>)}</tbody>
    </table></ListViewport>
  </article>);
  const squads = <><ReportImageExporter cupPhoto source="teams" title="Đội hình giải đấu" /><div className="cup-grid">{t.teams.map((s, i) => {
    const next = games.find(g => !g.result && g.sides.includes(i));
    const banned = next && eligibility(t, games, next).banned;
    return <article key={i} className="cup-tile public-squad" style={cupTeamColorStyle(i, s.color)}>
      <div className="cup-line"><h3>{team(i)}</h3></div>
      {playersByTier(stats.filter(p => p.teamIndex === i), s.captainId).map(p =>
        <div className="cup-line public-squad-row" key={p.position}>{player(p,true)}{banned?.has(p.id) && <b>Treo giò</b>}</div>)}
    </article>;
  })}</div></>;
  function leaders(field: "goals" | "assists", title: string) {
    const top = stats.filter(p => p[field]).sort((a,b) => b[field]-a[field]).slice(0,3);
    return <article className="cup-tile"><h3>{title}</h3>
      {!top.length && <small>Chưa có dữ liệu</small>}
      {top.map(p => <div className="cup-line" key={p.teamIndex+"-"+p.position}>{player(p)}<b>{p[field]}</b></div>)}
    </article>;
  }
  const sections: Record<string, React.ReactNode> = {};
  const roster = !t.confirmed && <PublicRoster players={t.roster.map((p, position) => ({
    name: p.name, keeper: p.keeper, tier: p.tier, position,
    avatarUrl: p.avatar ? assets + "roster-" + position + "?v=" + revision + "-" + p.avatar : null,
  }))} />;
  sections["Tổng quan"] = <div className="cup-stack">
    {!t.confirmed && <><p>Đội hình sẽ được công bố tại đây sau khi ban tổ chức xác nhận.</p>{roster}</>}
    {t.confirmed && !games.length && <><p>Đã chốt đội hình. Ban tổ chức chưa công bố lịch thi đấu.</p>{squads}</>}
    {!!upcoming.length && <><h2>Trận tiếp theo</h2><div className="cup-grid">{upcoming.slice(0,2).map(match)}</div></>}
    {!!played.length && <><h2>Kết quả theo lịch</h2><div className="cup-grid">{played.slice(-2).reverse().map(match)}</div></>}
    {!!played.length && <div className="cup-grid">{leaders("goals","Ghi bàn nhiều nhất")}{leaders("assists","Kiến tạo nhiều nhất")}</div>}
    {rankings}
  </div>;
  if (games.length) sections["Lịch đấu & kết quả"] = <div className="cup-grid">{games.map(match)}</div>;
  const third = games.find(g => g.id === "third");
  if (rounds.length) sections["Nhánh đấu"] = <div className="cup-stack">
    <div className="cup-bracket">{rounds.map(block => <section key={block[0].id} className="cup-round">
      {block.map(g => <div className="cup-node" key={g.id}>{match(g)}</div>)}
    </section>)}</div>{third && match(third)}
  </div>;
  if (tables.length) sections["BXH"] = <div className="cup-stack">{rankings}</div>;
  if (t.confirmed) sections["Đội hình"] = squads;
  else sections["Thành viên"] = roster;
  if (played.length) sections["Thống kê"] = <article className="cup-tile cup-stack">
    <h2>{goals} bàn thắng · {onField.length ? (goals/onField.length).toLocaleString("vi-VN",{ maximumFractionDigits: 2 }) : "–"} bàn/trận</h2>
    {onField.length !== played.length && <small>Thống kê bàn thắng không tính các trận xử thua.</small>}
    <ReportImageExporter cupPhoto source="table" title="Thống kê cầu thủ" disabled={!stats.length} />
    <ListViewport className="data-table-wrap"><table className="data-table">
      <thead><tr>{["Cầu thủ","Bàn","Kiến tạo","Phản lưới","Vàng","Đỏ"].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{stats.map(p => <tr key={p.teamIndex+"-"+p.position}><td>{player(p)}</td><td>{p.goals}</td><td>{p.assists}</td>
        <td>{p.own}</td><td>{p.yellow}</td><td>{p.red}</td></tr>)}</tbody>
    </table></ListViewport>
  </article>;
  sections["Điều lệ"] = <article className="cup-tile cup-stack"><h2>Điều lệ giải</h2>
    <p>{formats[t.rules.format]} · Sân {t.rules.size} · Tối thiểu {t.rules.minimum} người mỗi đội khi thi đấu.</p>
    <p>Hai vàng cùng trận hoặc đỏ trực tiếp: {t.rules.suspendNext !== false ? "nghỉ trận kế tiếp của đội" : "chỉ rời sân trận đó"}. Không cộng dồn thẻ vàng giữa các trận.</p>
    {t.regulationsSource === "google_docs" ? <CupDocument id={t.regulationsDocumentId} /> :
      t.regulationsHtml && <div className="cup-regulations-document" dangerouslySetInnerHTML={{ __html: t.regulationsHtml }} />}
  </article>;
  return <main className="cup public-cup cup-stack">
    <TournamentHero src={assets + "banner"} banner={t.banner} title={cup.title}>
      <div className="cup-line"><div className="public-club">{cup.logo && <img src={assets+"logo"} width="40" height="40" alt="" />}{cup.club}</div>
        <small>{!t.confirmed ? "Đang chuẩn bị" : complete ? "Đã kết thúc" : played.length ? "Đang diễn ra" : "Sắp diễn ra"}</small></div>
      <h1>{cup.title}</h1>
      <p>{[formatDate(cup.date), t.rules.venue, formats[t.rules.format], "Sân "+t.rules.size].filter(Boolean).join(" · ")}</p>
      <div className="public-counts"><strong>{t.rules.count} {t.confirmed ? "đội" : "đội dự kiến"}</strong><strong>{cup.playerCount} cầu thủ</strong>
        <strong>{!t.confirmed ? "Chờ chốt đội" : games.length ? played.length+" / "+games.length+" trận" : "Chờ xếp lịch"}</strong></div>
      {complete && <h2>Vô địch · {team(champion)}</h2>}
    </TournamentHero>
    <Viewer path={"/t/"+code} revision={revision} complete={complete} sections={sections} />
  </main>;
}
