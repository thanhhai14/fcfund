"use client";
import { useRef, useState } from "react";
import { MemberIdentity } from "@/components/member-identity";
import { MutationForm, PendingButton, SubmitButton } from "@/components/mutation-form";
import { teamColorForIndex } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import { matchSeedLabel } from "@/lib/seed-tier";
import { averageTournamentTeamSeed, cardNames, cupSnapshot, eligibility, fine, playersByTier, schedule, winner, type Fixture, type Tournament } from "@/lib/tournament";
import { Score, type Save } from "./score";
import { CupSeeds } from "./cup-seeds";
import { ManualSchedule } from "./manual-schedule";
import { TournamentRegulations } from "./regulations";
import { CupTeamName, cupTeamColorStyle } from "./team-name";
import { TeamDrawExperience } from "@/components/team-draw-experience";

function CupDraw({ t, action }: { t: Tournament; action?: Save }) {
  return (
    <TeamDrawExperience
      replayOnly={!action}
      tierOnly
      matchLabel="Giải đấu nội bộ"
      matchId="cup"
      action={action ?? (async () => ({ ok: false, message: "Chỉ xem lại" }))}
      defaultTeamCount={t.rules.count}
      defaultLookbackMatches={0}
      disabled
      hasTeams
      participants={t.roster.map((p) => ({
        participantId: p.id,
        memberId: p.id,
        name: p.name,
        avatarVersion: p.avatar,
        goalkeeperAvailable: p.keeper,
        formScore: 0,
        desiredPositions: [],
        playerStrength: null,
      }))}
      initialDraw={t.draw.length ? cupSnapshot(t) : null}
    >
      {action && <CupSeeds t={t} action={action} />}
    </TeamDrawExperience>
  );
}

function SquadTeamSelect({ teams, index, player }: { teams: Tournament["teams"]; index: number; player: Tournament["roster"][number] }) {
  const [selected, setSelected] = useState(index);
  return (
    <select className="cup-squad-select cup-team-select" style={cupTeamColorStyle(selected)}
      name={"team_" + player.id} value={selected} aria-label={"Đội của " + player.name}
      onChange={(event) => setSelected(Number(event.target.value))}>
      {teams.map((team, i) => <option key={i} value={i}>{team.name}</option>)}
    </select>
  );
}

function Squads({ t, edit = false }: { t: Tournament; edit?: boolean }) {
  return (
    <div className="cup-grid">
      {t.teams.map((team, i) => (
        <article key={i} className="team-card cup-squad" style={{ borderTopColor: teamColorForIndex(i + 1) }}>
          <header>
            <div>
              <h3><CupTeamName name={team.name} index={i} /></h3>
            </div>
            <strong>{team.players.length} người</strong>
          </header>
          <div className="team-metrics cup-seed-metrics">
            <span><small>GK</small><b>{team.players.filter(p => p.keeper).length}</b></span>
            <span title="Seed trung bình toàn đội, gồm cầu thủ dự bị; GK có trọng số 80%"><small>Seed trung bình</small>
              <b>{averageTournamentTeamSeed(team).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}</b>
            </span>
          </div>
          <div className="team-member-cards">
          {playersByTier(team.players).map((p) => (
            <div className="cup-squad-player" key={p.id}>
              <span className={`seed-chip ${p.tier.toLowerCase()}`}>{matchSeedLabel(p.tier, p.keeper)}</span>
              <MemberIdentity
                name={p.name}
                memberId={p.id}
                avatarVersion={p.avatar}
                compact
              />
              {edit && <SquadTeamSelect teams={t.teams} index={i} player={p} />}
            </div>
          ))}
          </div>
        </article>
      ))}
    </div>
  );
}

function RenameTeams({ t, revision, action }: { t: Tournament; revision: number; action: Save }) {
  return (
    <details className="panel">
      <summary>Đổi tên đội</summary>
      <MutationForm action={action} className="cup-stack">
        <input type="hidden" name="op" value="rename-teams" />
        <div className="cup-grid" key={revision}>
          {t.teams.map((team, i) => (
            <label key={i}>
              <span>Tên đội · <CupTeamName name={team.name} index={i} /></span>
              <input name="teamName" defaultValue={team.name} maxLength={40} required />
            </label>
          ))}
        </div>
        <SubmitButton>Lưu tên đội</SubmitButton>
      </MutationForm>
    </details>
  );
}

function Stats({ t }: { t: Tournament }) {
  const players = t.teams.flatMap((team, teamIndex) =>
    team.players.map((p) => ({ ...p, team: team.name, teamIndex, goals: 0, assists: 0, own: 0, yellow: 0, red: 0, fee: 0 })),
  );
  const byId = new Map(players.map((p) => [p.id, p]));
  for (const r of Object.values(t.results)) {
    for (const g of r.goals) {
      const scorer = byId.get(g.scorer)!;
      if (g.own) scorer.own++;
      else scorer.goals++;
      if (g.assist) byId.get(g.assist)!.assists++;
    }
    for (const c of r.cards) {
      const player = byId.get(c.player)!;
      if (c.kind !== "yellow") player.red++;
      player.yellow += c.kind === "red" ? 0 : c.kind === "second" ? 2 : 1;
      player.fee += fine(c.kind, t.rules);
    }
  }
  return (
    <article className="cup-tile">
      <div className="cup-line">
        <h2>Thành tích cá nhân</h2>
        <b>Phạt trong giải: {formatMoney(players.reduce((s, p) => s + p.fee, 0))}</b>
      </div>
      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              {["Cầu thủ", "Bàn", "Kiến tạo", "Phản lưới", "Vàng", "Đỏ", "Tiền phạt"].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players
              .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
              .map((p) => (
                <tr key={p.id}>
                  <td>
                    <MemberIdentity
                      name={p.name}
                      secondary={<CupTeamName name={p.team} index={p.teamIndex} />}
                      avatarVersion={p.avatar}
                      memberId={p.id}
                      compact
                    />
                  </td>
                  <td>
                    <b>{p.goals}</b>
                  </td>
                  <td>{p.assists}</td>
                  <td>{p.own}</td>
                  <td>{p.yellow}</td>
                  <td>{p.red}</td>
                  <td>{formatMoney(p.fee)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <small>
        Hai vàng cùng trận được thống kê là hai vàng và một đỏ gián tiếp, chỉ phạt một đỏ. Không cộng vào công nợ.
      </small>
    </article>
  );
}

export function Board({
  t,
  admin,
  manage,
  action,
  revision,
  playerEditor,
  setupEditor,
}: {
  t: Tournament;
  admin: boolean;
  manage: boolean;
  action: Save;
  revision: number;
  playerEditor?: React.ReactNode;
  setupEditor?: React.ReactNode;
}) {
  const { games, tables, rounds, complete, champion } = schedule(t);
  const [tab, setTab] = useState("Lịch đấu");
  const [active, setActive] = useState<Fixture | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const names = new Map(t.roster.map((p) => [p.id, p.name]));
  const tabs = ["Lịch đấu", ...(tables.length ? ["BXH"] : []), "Đội hình", "Thống kê", "Điều lệ"];
  const r = t.rules;
  const regulations = <TournamentRegulations t={t} manage={manage} action={action} revision={revision} />;
  const renderSetup = (content: React.ReactNode) => (
    <div className="cup-stack">
      <nav className="cup-tabs" aria-label="Chuẩn bị giải">
        <button type="button" aria-pressed={tab !== "Điều lệ"} onClick={() => setTab("Lịch đấu")}>Chuẩn bị giải</button>
        <button type="button" aria-pressed={tab === "Điều lệ"} onClick={() => setTab("Điều lệ")}>Điều lệ</button>
      </nav>
      {tab === "Điều lệ" ? regulations : <>{content}{setupEditor}</>}
    </div>
  );
  if (!t.teams.length)
    return renderSetup(
      <article className="panel cup-stack">
        <h2>Seed của giải</h2>
        <p>Chỉ áp dụng cho giải này. Cần {r.count} GK riêng, không mượn GK.</p>
        <CupDraw t={t} action={action} />
      </article>
    );
  if (!t.confirmed)
    return renderSetup(
      <div className="cup-stack">
        <div className="cup-line">
          <h2>Đội hình bốc thăm</h2>
          <CupDraw t={t} />
        </div>
        <p>Chọn đội mới để đổi cầu thủ trước khi chốt. Mỗi đội phải có đúng 1 GK chính. Bạn có thể đặt tên đội sau khi xác nhận.</p>
        <MutationForm action={action} className="cup-stack">
          <Squads t={t} edit />
          <div className="cup-pair">
            <PendingButton className="button secondary" name="op" value="save-lineup">Lưu đội hình nháp</PendingButton>
            <PendingButton name="op" value="confirm">Xác nhận đội hình</PendingButton>
          </div>
        </MutationForm>
        {admin && (
          <details className="panel">
            <summary>Điều chỉnh Seed và bốc lại</summary>
            <p>Lưu Tier và GK chỉ áp dụng cho lần bốc tiếp theo, không đổi đội hình nháp phía trên.</p>
            <CupDraw t={t} action={action} />
          </details>
        )}
      </div>
    );
  if (!t.order.length)
    return renderSetup(
      <div className="cup-stack">
        <h2>Đội hình đã chốt</h2>
        <Squads t={t} />
        {manage && (
          <>
            <RenameTeams t={t} revision={revision} action={action} />
            <MutationForm action={action}>
              <input type="hidden" name="op" value="schedule" />
              <SubmitButton>Bốc thăm lịch thi đấu</SubmitButton>
            </MutationForm>
            <ManualSchedule t={t} action={action} />
          </>
        )}
      </div>
    );

  function match(m: Fixture, index: number) {
    const bye = m.sides.includes(-2),
      win = winner(m);
    const { blocked, banned } = eligibility(t, games, m);
    const waiting = m.sides.some((s) => s < 0);
    return (
      <article key={m.id} className="cup-game">
        <div className="cup-line">
          <small>
            {m.group || m.id === "third" || m.round === "Chung kết" ? m.round : m.round + " " + (index + 1)}
          </small>
          <b>{bye ? "Miễn vòng" : m.result ? "Đã đấu" : waiting ? "Chờ đội" : "Chưa đấu"}</b>
        </div>
        {m.sides.map((s, i) => (
          <div className={"cup-side" + (s === win && win >= 0 ? " won" : "")} key={i}>
            <span>{s < 0 ? m.labels[i] : <CupTeamName name={t.teams[s].name} index={s} />}</span>
            <strong>{m.result?.score[i] ?? "–"}</strong>
          </div>
        ))}
        {m.result?.pens && <small>Luân lưu {m.result.pens.join(" – ")}</small>}
        {!bye && !m.result && !waiting && (
          <>
            {[...banned]
              .filter((id) => m.sides.some((s) => t.teams[s].players.some((p) => p.id === id)))
              .map((id) => (
                <p key={id} className="cup-alert">
                  {names.get(id)} · Treo giò
                </p>
              ))}
            {blocked && <small>{blocked}</small>}
          </>
        )}
        {(m.result || (!blocked && manage && !bye)) && (
          <button
            type="button"
            className={"button " + (m.result ? "secondary" : "primary")}
            onClick={() => {
              setActive(m);
              dialog.current?.showModal();
            }}
          >
            {m.result ? "Chi tiết" : "Nhập kết quả"}
          </button>
        )}
      </article>
    );
  }
  const result = active?.result;
  const third = games.find((m) => m.id === "third");
  return (
    <div className="cup-stack">
      <div className="cup-line">
        <h2>{complete ? <>Vô địch · <CupTeamName name={t.teams[champion].name} index={champion} /></> : "Tiến độ giải"}</h2>
        <b>
          {Object.keys(t.results).length} / {games.length} trận
        </b>
      </div>
      <nav className="cup-tabs">
        {tabs.map((label) => (
          <button key={label} aria-pressed={label === tab} onClick={() => setTab(label)}>
            {label}
          </button>
        ))}
      </nav>
      {tab === "Lịch đấu" && (
        <>
          {tables.map(({ group }) => (
            <div className="cup-stack" key={group}>
              <h2>{group === "Chung" ? "Vòng tròn" : "Bảng " + group}</h2>
              <div className="cup-grid">{games.filter((m) => m.group === group).map(match)}</div>
            </div>
          ))}
          {!!rounds.length && (
            <>
              <h2>Nhánh đấu</h2>
              <div className="cup-bracket">
                {rounds.map((block) => (
                  <section className="cup-round" key={block[0].id}>
                    {block.map((m, i) => (
                      <div className="cup-node" key={m.id}>
                        {match(m, i)}
                      </div>
                    ))}
                  </section>
                ))}
              </div>
            </>
          )}
          {third && <div className="cup-grid">{match(third, 0)}</div>}
        </>
      )}
      {tab === "BXH" && (
        <>
          {tables.map(({ group, rows }) => (
            <article className="cup-tile" key={group}>
              <h2>{group === "Chung" ? "Bảng xếp hạng" : "Bảng " + group}</h2>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      {["Hạng", "Đội", "Trận", "T", "H", "B", "BT", "BB", "HS", "Fair Play", "Điểm"].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
                      <tr key={row.id}>
                        <td>{i + 1}</td>
                        <td><CupTeamName name={t.teams[row.id].name} index={row.id} /></td>
                        <td>{row.played}</td>
                        <td>{row.won}</td>
                        <td>{row.drawn}</td>
                        <td>{row.lost}</td>
                        <td>{row.gf}</td>
                        <td>{row.ga}</td>
                        <td>{row.gd}</td>
                        <td>{row.fair}</td>
                        <td>
                          <b>{row.points}</b>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          ))}
          <small>
            Thắng 3, hòa 1, thua 0. Bằng điểm xét đối đầu (điểm, hiệu số, bàn thắng), sau đó hiệu số và bàn thắng
            toàn bảng, Fair Play, thứ tự bốc thăm.
          </small>
        </>
      )}
      {tab === "Đội hình" && (
        <>
          <Squads t={t} />
          {manage && <RenameTeams t={t} revision={revision} action={action} />}
          {playerEditor}
          <CupDraw t={t} />
          <details>
            <summary>Đội hình gốc khi bốc thăm</summary>
            <Squads t={{ ...t, teams: t.draw }} />
          </details>
        </>
      )}
      {tab === "Thống kê" && <Stats t={t} />}
      {tab === "Điều lệ" && regulations}
      <dialog ref={dialog} aria-label="Chi tiết trận" onClose={() => setActive(null)}>
        <div className="cup-line">
          <h2>{active?.round}</h2>
          <button
            type="button"
            className="button secondary"
            aria-label="Đóng"
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </div>
        {active &&
          (result ? (
            <div className="cup-stack">
              <h3>
                <CupTeamName name={t.teams[active.sides[0]].name} index={active.sides[0]} /> {result.score.join(" – ")} <CupTeamName name={t.teams[active.sides[1]].name} index={active.sides[1]} />
              </h3>
              {result.pens && <p>Luân lưu {result.pens.join(" – ")}</p>}
              <p>GK: {result.keepers.map((id) => names.get(id)).join(" / ")}</p>
              {result.goals.map((g, i) => (
                <p key={i}>
                  <CupTeamName name={t.teams[active.sides[g.side]].name} index={active.sides[g.side]} /> · {names.get(g.scorer)}{" "}
                  {g.own ? "(phản lưới)" : g.assist ? " · Kiến tạo: " + names.get(g.assist) : ""}
                </p>
              ))}
              {result.cards.map((c) => (
                <p key={c.player}>
                  {names.get(c.player)} · {cardNames[c.kind]} · {formatMoney(fine(c.kind, r))}
                </p>
              ))}
              {admin && (
                <details>
                  <summary>Đính chính kết quả</summary>
                  <MutationForm action={action}>
                    <input type="hidden" name="game" value={active.id} />
                    <input type="hidden" name="op" value="undo" />
                    <SubmitButton variant="danger">Hủy kết quả để nhập lại</SubmitButton>
                  </MutationForm>
                </details>
              )}
            </div>
          ) : (
            <Score t={t} m={active} games={games} action={action} />
          ))}
      </dialog>
    </div>
  );
}
