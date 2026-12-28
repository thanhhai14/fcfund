"use client";
import { CupTabs } from "@/components/cup-tabs";
import { ReportImageExporter } from "@/components/report-image-exporter";
import { ListViewport } from "@/components/list-viewport";
import { SettingsGroup } from "@/components/settings-group";
import { ClientImageError, optimizeTeamLogo } from "@/lib/client-image";
import { useEffect, useRef, useState } from "react";
import { MemberIdentity } from "@/components/member-identity";
import { MutationForm, PendingButton, SubmitButton } from "@/components/mutation-form";
import { TEAM_COLOR_PALETTE, TEAM_COLOR_FALLBACK, teamColorForIndex } from "@/lib/constants";
import { formatMoney } from "@/lib/format";
import { tournamentStats } from "@/lib/tournament-stats";
import { matchSeedLabel } from "@/lib/seed-tier";
import { averageTournamentTeamSeed, cardNames, cupSnapshot, eligibility, fine, playersByTier, schedule, winner, type Fixture, type SquadProfile, type Tournament } from "@/lib/tournament";
import { SquadPlayerMeta } from "@/components/squad-player-meta";
import { Score, type Save } from "./score";
import { CupSeeds } from "./cup-seeds";
import { ManualSchedule } from "./manual-schedule";
import { TournamentRegulations } from "./regulations";
import { CaptainBadge, CupTeamName, cupTeamColorStyle } from "./team-name";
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
    <select className="cup-squad-select cup-team-select" style={cupTeamColorStyle(selected, teams[selected].color)}
      name={"team_" + player.id} value={selected} aria-label={"Đội của " + player.name}
      onChange={(event) => setSelected(Number(event.target.value))}>
      {teams.map((team, i) => <option key={i} value={i}>{team.name}</option>)}
    </select>
  );
}

type SquadProfiles = Record<string, SquadProfile>;

function Squads({ t, squadProfiles, edit = false }: { t: Tournament; squadProfiles: SquadProfiles; edit?: boolean }) {
  return (
    <><ReportImageExporter cupPhoto source="teams" title={t.teams === t.draw ? "Đội hình gốc khi bốc thăm" : "Đội hình giải đấu"} subtitle={edit ? "Bản nháp · Theo đội hình đã lưu" : undefined} disabled={!t.teams.length} />
    <div className="cup-grid cup-squads-grid">
      {t.teams.map((team, i) => (
        <article key={i} className="team-card cup-squad" style={{ borderTopColor: team.color ?? teamColorForIndex(i + 1) }}>
          <header>
            <div>
              <h3><CupTeamName team={team} index={i} /></h3>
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
          {playersByTier(team.players, team.captainId).map((p) => (
            <div className="cup-squad-player" key={p.id}>
              <span className={`seed-chip ${p.tier.toLowerCase()}`}>{matchSeedLabel(p.tier, p.keeper)}</span>
              <MemberIdentity preview
                name={p.name}
                nameBadge={p.id === team.captainId && <CaptainBadge color={team.color} index={i} />}
                secondary={<SquadPlayerMeta profile={squadProfiles[p.id]} keeper={p.keeper} tierLabel={matchSeedLabel(p.tier, p.keeper)} />}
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
    </div></>
  );
}

function TeamLogoField({ index, exists }: { index: number; exists: boolean }) {
  const [preview, setPreview] = useState("");
  const [clear, setClear] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const form = fileInput.current?.form;
    const reset = () => { setPreview(""); setClear(false); };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  return <div className="cup-logo-field">
    <label>{exists ? "Thay logo" : "Logo đội"}
      <input ref={fileInput} type="file" name={"logo-" + index} accept="image/jpeg,image/png,image/webp" disabled={clear}
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          setPreview(file ? URL.createObjectURL(file) : "");
        }} />
    </label>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {preview && <img width="56" height="56" src={preview} alt="Logo đã chọn" />}
    {exists && !preview && <label className="check-field">
      <input type="checkbox" name={"clear-" + index} checked={clear} onChange={e => setClear(e.target.checked)} />
      Xóa logo, dùng hình khiên
    </label>}
  </div>;
}

function TeamFields({ teams }: { teams: Tournament["teams"] }) {
  const [colors, setColors] = useState(() => teams.map((s,i) => (s.color ?? teamColorForIndex(i+1)).toLowerCase()));
  const palette = [...TEAM_COLOR_PALETTE, TEAM_COLOR_FALLBACK, "#315EDC", "#743FAD", "#000000", "#FFFFFF"];
  return <>
    <div className="cup-grid">
      {teams.map((team, i) => (
        <fieldset key={i} className="cup-settings-fields">
          <legend><CupTeamName team={{ name: team.name, logo: team.logo, color: colors[i] }} index={i} /></legend>
          <label>Tên đội<input name="teamName" defaultValue={team.name} maxLength={40} required /></label>
          <label>Màu áo
            <input type="color" name="teamColor" value={colors[i]} list="cup-shirts"
              onChange={e => setColors(current => current.map((color,j) => i === j ? e.target.value : color))} />
          </label>
          <TeamLogoField index={i} exists={!!team.logo} />
          <label>Đội trưởng
            <select name="captain" defaultValue={team.captainId ?? ""}>
              <option value="">Chưa chọn</option>
              {playersByTier(team.players).map(p => <option key={p.id} value={p.id}>{p.name}{p.keeper ? " · GK" : ""}</option>)}
            </select>
          </label>
        </fieldset>
      ))}
    </div>
    <datalist id="cup-shirts">{palette.map(color => <option key={color} value={color} />)}</datalist>
    {new Set(colors).size !== colors.length && <small role="status">Một số đội đang trùng màu áo. Bạn vẫn có thể lưu.</small>}
  </>;
}

function TeamSettings({ t, revision, action }: { t: Tournament; revision: number; action: Save }) {
  async function save(data: FormData) {
    let bytes = 0;
    try {
      for (const i of t.teams.keys()) {
        const key = "logo-" + i;
        const file = data.get(key);
        data.delete(key);
        if (!(file instanceof File) || !file.size) continue;
        const logo = await optimizeTeamLogo(file);
        bytes += logo.size;
        if (bytes > 3 * 1024 * 1024) throw new ClientImageError("Tổng logo quá lớn. Hãy lưu ít đội hơn mỗi lần.");
        data.set(key, logo);
      }
    } catch (e) {
      return { ok: false, message: e instanceof ClientImageError ? e.message : "Không xử lý được logo." };
    }
    return action(data);
  }
  return (
    <SettingsGroup title="Thiết lập đội bóng" icon="shield"
      description="Tên đội, màu áo, logo và đội trưởng">
      <MutationForm action={save} className="cup-stack">
        <input type="hidden" name="op" value="configure-teams" />
        <small>Logo tùy chọn · JPG, PNG hoặc WebP tối đa 10 MB/ảnh. Tổng ảnh gửi tối đa 3 MB/lần lưu. Nếu không có logo, đội dùng hình khiên theo màu áo.</small>
        <TeamFields key={revision} teams={t.teams} />
        <SubmitButton>Lưu thiết lập đội</SubmitButton>
      </MutationForm>
    </SettingsGroup>
  );
}

function Stats({ t }: { t: Tournament }) {
  const players = tournamentStats(t);
  return (
    <article className="cup-tile">
      <div className="cup-line">
        <h2>Thành tích cá nhân</h2>
        <b>Phạt trong giải: {formatMoney(players.reduce((s, p) => s + p.fee, 0))}</b>
      </div>
      <ReportImageExporter cupPhoto source="table" title="Thống kê cầu thủ" disabled={!players.length} />
      <ListViewport className="data-table-wrap">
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
              .map((p) => (
                <tr key={p.id}>
                  <td>
                    <MemberIdentity preview
                      name={p.name}
                      secondary={<CupTeamName team={t.teams[p.teamIndex]} index={p.teamIndex} />}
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
      </ListViewport>
      <small>
        Hai vàng cùng trận được thống kê là hai vàng và một đỏ gián tiếp, chỉ phạt một đỏ. Không cộng vào công nợ.
      </small>
    </article>
  );
}

export function Board({
  t,
  squadProfiles,
  admin,
  manage,
  action,
  revision,
  playerEditor,
  setupEditor,
}: {
  t: Tournament;
  squadProfiles: SquadProfiles;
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
  const nextGame = manage && !complete ? games.find(game => !game.result && game.sides.every(side => side >= 0)
    && !eligibility(t, games, game).blocked) : undefined;
  const steps = ["Thành viên", "Seed và bốc thăm", "Chốt đội hình", "Xếp lịch", "Ghi kết quả", "Hoàn thành"];
  const step = !t.roster.length ? 0 : !t.teams.length ? 1 : !t.confirmed ? 2 : !t.order.length ? 3 : complete ? 5 : 4;
  const progress = manage && <section className="cup-progress" aria-label="Các bước tổ chức giải">
    <ol>{steps.map((name, i) => <li key={name} aria-current={i === step ? "step" : undefined}
      className={i < step ? "done" : ""}><span>{i < step ? "✓" : i + 1}</span>{name}</li>)}</ol>
    {nextGame && <div className="cup-line">
      <span>Có thể nhập kết quả · {nextGame.round}: <CupTeamName team={t.teams[nextGame.sides[0]]} index={nextGame.sides[0]} /> – <CupTeamName team={t.teams[nextGame.sides[1]]} index={nextGame.sides[1]} /></span>
      <button type="button" className="button secondary" onClick={() => {
        setActive(nextGame);
        dialog.current?.showModal();
      }}>Nhập kết quả</button>
    </div>}
  </section>;
  const renderSetup = (content: React.ReactNode) => (
    <div className="cup-stack">
      {progress}
      <CupTabs label="Chuẩn bị giải">
        <button type="button" aria-pressed={tab !== "Điều lệ"} onClick={() => setTab("Lịch đấu")}>Chuẩn bị giải</button>
        <button type="button" aria-pressed={tab === "Điều lệ"} onClick={() => setTab("Điều lệ")}>Điều lệ</button>
      </CupTabs>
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
          <Squads t={t} squadProfiles={squadProfiles} edit />
          <div className="cup-pair">
            <PendingButton className="button secondary" name="op" value="save-lineup">Lưu đội hình nháp</PendingButton>
            <PendingButton name="op" value="confirm">Xác nhận đội hình</PendingButton>
          </div>
        </MutationForm>
        {admin && (
          <SettingsGroup title="Điều chỉnh Seed và bốc lại" icon="star"
            description="Đánh giá lại Tier trước khi chia đội lại">
            <p>Lưu Tier và GK chỉ áp dụng cho lần bốc tiếp theo, không đổi đội hình nháp phía trên.</p>
            <CupDraw t={t} action={action} />
          </SettingsGroup>
        )}
      </div>
    );
  if (!t.order.length)
    return renderSetup(
      <div className="cup-stack">
        <h2>Đội hình đã chốt</h2>
        <Squads t={t} squadProfiles={squadProfiles} />
        {manage && (
          <>
            <TeamSettings t={t} revision={revision} action={action} />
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
    const { blocked, banned, shortTeams } = eligibility(t, games, m);
    const waiting = m.sides.some((s) => s < 0);
    return (
      <article key={m.id} className="cup-game">
        <div className="cup-line">
          <small>
            {m.group || m.id === "third" || m.round === "Chung kết" ? m.round : m.round + " " + (index + 1)}
          </small>
          <b>{bye ? "Miễn vòng" : m.result?.forfeit !== undefined ? "Xử thua 0–3" : m.result ? "Đã đấu" : waiting ? "Chờ đội" : "Chưa đấu"}</b>
        </div>
        {m.sides.map((s, i) => (
          <div className={"cup-side" + (s === win && win >= 0 ? " won" : "")} key={i}>
            <span>{s < 0 ? m.labels[i] : <CupTeamName team={t.teams[s]} index={s} />}</span>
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
            {!blocked && shortTeams.length === 1 && <small><CupTeamName team={t.teams[shortTeams[0]]} index={shortTeams[0]} /> không đủ quân số tối thiểu.</small>}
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
        <h2>{complete ? <>Vô địch · <CupTeamName team={t.teams[champion]} index={champion} /></> : "Tiến độ giải"}</h2>
        <b>
          {Object.keys(t.results).length} / {games.length} trận
        </b>
      </div>
      {progress}
      <CupTabs>
        {tabs.map((label) => (
          <button key={label} aria-pressed={label === tab} onClick={() => setTab(label)}>
            {label === "BXH" ? "Bảng xếp hạng" : label === "Lịch đấu" ? "Lịch thi đấu" : label}
          </button>
        ))}
      </CupTabs>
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
              <ReportImageExporter cupPhoto source="table" title={group === "Chung" ? "Bảng xếp hạng" : "Bảng " + group} disabled={!rows.length} />
              <ListViewport className="data-table-wrap">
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
                        <td><CupTeamName team={t.teams[row.id]} index={row.id} /></td>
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
              </ListViewport>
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
          <Squads t={t} squadProfiles={squadProfiles} />
          {manage && <TeamSettings t={t} revision={revision} action={action} />}
          {playerEditor}
          <CupDraw t={t} />
          <SettingsGroup title="Đội hình gốc khi bốc thăm" icon="people-group"
            description="Xem các đội trước khi điều chỉnh nhân sự">
            <Squads t={{ ...t, teams: t.draw }} squadProfiles={squadProfiles} />
          </SettingsGroup>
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
                <CupTeamName team={t.teams[active.sides[0]]} index={active.sides[0]} /> {result.score.join(" – ")} <CupTeamName team={t.teams[active.sides[1]]} index={active.sides[1]} />
              </h3>
              {result.pens && <p>Luân lưu {result.pens.join(" – ")}</p>}
              {result.forfeit !== undefined
                ? <p><CupTeamName team={t.teams[active.sides[result.forfeit]]} index={active.sides[result.forfeit]} /> bị xử thua 0–3. Không tính bàn cá nhân.</p>
                : <p>GK: {result.keepers.map((id) => names.get(id)).join(" / ")}</p>}
              {result.goals.map((g, i) => (
                <p key={i}>
                  <CupTeamName team={t.teams[active.sides[g.side]]} index={active.sides[g.side]} /> · {names.get(g.scorer)}{" "}
                  {g.own ? "(phản lưới)" : g.assist ? " · Kiến tạo: " + names.get(g.assist) : ""}
                </p>
              ))}
              {result.cards.map((c) => (
                <p key={c.player}>
                  {names.get(c.player)} · {cardNames[c.kind]} · {formatMoney(fine(c.kind, r))}
                </p>
              ))}
              {admin && (
                <SettingsGroup title="Đính chính kết quả" icon="edit"
                  description="Hủy kết quả hiện tại để nhập lại">
                  <MutationForm action={action} confirmLabel="Hủy kết quả"
                    confirmMessage={`Hủy kết quả ${active.round}?\n${t.teams[active.sides[0]].name} ${result.score.join(" – ")} ${t.teams[active.sides[1]].name}\nBàn thắng, kiến tạo và thẻ của trận này sẽ bị xóa. Tiền phạt, án treo giò và xếp hạng hoặc nhánh đấu sẽ được tính lại.`}>
                    <input type="hidden" name="game" value={active.id} />
                    <input type="hidden" name="op" value="undo" />
                    <SubmitButton variant="danger">Hủy kết quả để nhập lại</SubmitButton>
                  </MutationForm>
                </SettingsGroup>
              )}
            </div>
          ) : (
            <Score squadProfiles={squadProfiles} key={active.id} t={t} m={active} games={games} action={action} />
          ))}
      </dialog>
    </div>
  );
}
