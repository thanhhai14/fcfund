"use client";

import { Fragment, useState, type ReactNode } from "react";
import { MutationForm, SubmitButton } from "@/components/mutation-form";
import { scorePlayerLabel, type SquadProfile, cardNames, eligibility, fine, type Fixture, type Result, type Tournament } from "@/lib/tournament";
import { formatMoney } from "@/lib/format";
import { CupTeamName } from "./team-name";

export type Save = (data: FormData) => Promise<{ ok: boolean; message: string; draw?: import("@/lib/team-draw-snapshot").TeamDrawSnapshot }>;

function ScoreRow({ label, field }: { label: string; field: (side: 0 | 1) => ReactNode }) {
  return <>{field(0)}<span className="cup-score-label">{label}</span>{field(1)}</>;
}

export function Score({ t, m, games, action, squadProfiles }: { squadProfiles: Record<string, SquadProfile>; t: Tournament; m: Fixture; games: Fixture[]; action: Save }) {
  const { banned, blocked, shortTeams } = eligibility(t, games, m);
  const [mode, setMode] = useState("");
  const sides = m.sides.map((id) => t.teams[id]);
  const [scores, setScores] = useState(["", ""]);
  const [pens, setPens] = useState(["", ""]);
  const [goals, setGoals] = useState<Record<string, Result["goals"][number]>>({});
  const [cards, setCards] = useState<Result["cards"]>([]);
  const [keepers, setKeepers] = useState(() =>
    sides.map((team) => team.players.find((p) => p.keeper && !banned.has(p.id))?.id ?? ""),
  );
  if (blocked) return <p>{blocked}</p>;
  const forfeit = mode === "0" ? 0 : mode === "1" ? 1 : null;
  const method = (
    <label>Cách ghi nhận kết quả
      <select value={mode} onChange={e => setMode(e.target.value)}>
        <option value="">{shortTeams.length ? "Chọn đội bị xử thua" : "Thi đấu bình thường"}</option>
        {sides.map((team, i) => (
          <option key={i} value={i} disabled={shortTeams.includes(m.sides[1-i])}>
            Xử thua 0–3 · {team.name}
          </option>
        ))}
      </select>
    </label>
  );
  if (forfeit !== null || shortTeams.length) {
    return <MutationForm action={action} className="cup-stack">
      <input type="hidden" name="op" value="result" />
      <input type="hidden" name="game" value={m.id} />
      {method}
      {forfeit === null ? <p><CupTeamName team={t.teams[shortTeams[0]]} index={shortTeams[0]} /> không đủ quân số tối thiểu theo điều lệ.</p> : <>
        <input type="hidden" name="payload" value={JSON.stringify({ forfeit })} />
        <div className="cup-score-grid">
          <div className="cup-score-team"><CupTeamName team={sides[0]} index={m.sides[0]} /></div>
          <strong>{forfeit === 0 ? "0 – 3" : "3 – 0"}</strong>
          <div className="cup-score-team"><CupTeamName team={sides[1]} index={m.sides[1]} /></div>
        </div>
        <p><CupTeamName team={sides[forfeit]} index={m.sides[forfeit]} /> bị xử thua. Không ghi nhận GK, bàn thắng cá nhân, kiến tạo hay thẻ phạt.</p>
        <SubmitButton variant="danger">Xác nhận xử thua 0–3</SubmitButton>
      </>}
    </MutationForm>;
  }
  const shoot = !m.group && scores[0] !== "" && scores[1] !== "" && +scores[0] === +scores[1];
  const eligible = sides.map((team) => team.players.filter((p) => !banned.has(p.id)));
  const participants = eligible.flat();
  const entries = ([0, 1] as const).flatMap((side) =>
    Array.from({ length: Math.min(99, Number(scores[side])) }, (_, n) => {
      const key = side + "-" + n;
      return { key, n, goal: goals[key] ?? { side, scorer: "", assist: null, own: false } };
    }),
  );
  const payload = {
    score: scores.map(Number),
    pens: shoot ? pens.map(Number) : null,
    goals: entries.map((e) => e.goal),
    keepers,
    cards,
  };
  const noWinner = shoot && Number(pens[0]) === Number(pens[1]);
  return (
    <MutationForm action={action} className="cup-stack">
      <input type="hidden" name="op" value="result" />
      <input type="hidden" name="game" value={m.id} />
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      {method}
      <div className="cup-score-grid">
        {sides.map((team, i) => (
          <Fragment key={m.sides[i]}>
            {i === 1 && <span aria-hidden="true" />}
            <div className="cup-score-team"><CupTeamName team={team} index={m.sides[i]} /></div>
          </Fragment>
        ))}
        <ScoreRow label="Tỉ số" field={(i) => (
          <input
            aria-label={`Tỉ số · ${sides[i].name}`}
            type="number"
            min="0"
            max="99"
            inputMode="numeric"
            required
            value={scores[i]}
            onChange={(e) => setScores(scores.map((v, j) => (j === i ? e.target.value : v)))}
          />
        )} />
        {shoot && <ScoreRow label="Luân lưu" field={(i) => (
          <input
            aria-label={`Luân lưu · ${sides[i].name}`}
            type="number"
            min="0"
            max="99"
            inputMode="numeric"
            required
            value={pens[i]}
            onChange={(e) => setPens(pens.map((v, j) => (j === i ? e.target.value : v)))}
          />
        )} />}
        <ScoreRow label="GK" field={(i) => (
          <select
            aria-label={`GK · ${sides[i].name}`}
            required
            value={keepers[i]}
            onChange={(e) => setKeepers(keepers.map((v, j) => (j === i ? e.target.value : v)))}
          >
            <option value="">Chọn GK</option>
            {eligible[i].map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )} />
      </div>
      {shoot && <small>Chỉ nhập tỷ số luân lưu để phân thắng bại. Không tính vào bàn cá nhân.</small>}
      {sides
        .flatMap((team) => team.players)
        .filter((p) => banned.has(p.id))
        .map((p) => (
          <strong key={p.id} className="cup-alert">
            {p.name} · Treo giò trận này
          </strong>
        ))}
      {entries.map(({ key, n, goal: g }) => {
        const patch = (fields: Partial<typeof g>) => setGoals({ ...goals, [key]: { ...g, ...fields } });
        return (
          <fieldset key={key}>
            <legend>
              <CupTeamName team={sides[g.side]} index={m.sides[g.side]} /> · Bàn {n + 1}
            </legend>
            <label className="check-field">
              <input
                type="checkbox"
                checked={g.own}
                onChange={(e) => patch({ own: e.target.checked, scorer: "", assist: null })}
              />{" "}
              Phản lưới nhà
            </label>
            <div className="cup-pair cup-goal-fields">
              <label className="cup-floating-field">
                <span>{g.own ? "Người phản lưới" : "Người ghi bàn"}</span>
                <select
                  required
                  value={g.scorer}
                  onChange={(e) => patch({ scorer: e.target.value, assist: null })}
                >
                  <option value="">Chọn cầu thủ</option>
                  {eligible[g.own ? 1 - g.side : g.side].map((p) => (
                    <option value={p.id} key={p.id}>
                      {scorePlayerLabel(p.name, squadProfiles[p.id])}
                    </option>
                  ))}
                </select>
              </label>
              {!g.own && (
                <label className="cup-floating-field">
                  <span>Kiến tạo (tùy chọn)</span>
                  <select
                    value={g.assist ?? ""}
                    onChange={(e) => patch({ assist: e.target.value || null })}
                  >
                    <option value="">Không kiến tạo</option>
                    {eligible[g.side]
                      .filter((p) => p.id !== g.scorer)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {scorePlayerLabel(p.name, squadProfiles[p.id])}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>
          </fieldset>
        );
      })}
      <div className="cup-line">
        <h3>Thẻ phạt</h3>
        <button
          className="button secondary"
          type="button"
          disabled={cards.length >= participants.length}
          onClick={() => setCards([...cards, { player: "", kind: "yellow" }])}
        >
          + Thêm thẻ
        </button>
      </div>
      {cards.map((card, i) => (
        <div key={i} className="cup-card-row">
          <select
            required
            aria-label="Người nhận thẻ"
            value={card.player}
            onChange={(e) => setCards(cards.map((c, j) => (j === i ? { ...c, player: e.target.value } : c)))}
          >
            <option value="">Chọn cầu thủ</option>
            {eligible.map((list, j) => (
              <optgroup key={j} label={sides[j].name}>
                {list
                  .filter((p) => !cards.some((c, k) => k !== i && c.player === p.id))
                  .map((p) => (
                    <option value={p.id} key={p.id}>
                      {scorePlayerLabel(p.name, squadProfiles[p.id])}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          <select
            aria-label="Mức thẻ trong trận"
            value={card.kind}
            onChange={(e) =>
              setCards(cards.map((c, j) => (j === i ? { ...c, kind: e.target.value as typeof card.kind } : c)))
            }
          >
            {Object.entries(cardNames).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button
            className="button secondary"
            type="button"
            aria-label="Bỏ thẻ"
            onClick={() => setCards(cards.filter((_, j) => i !== j))}
          >
            ×
          </button>
        </div>
      ))}
      {!!cards.length && (
        <small>
          Tổng phạt: {formatMoney(cards.reduce((sum, c) => sum + fine(c.kind, t.rules), 0))}. Chọn một mức cho mỗi
          người. Nhận đỏ trực tiếp hoặc 2 vàng cùng trận: {t.rules.suspendNext !== false ? "nghỉ trận kế tiếp trong giải" : "chỉ rời sân trận đó"}.
        </small>
      )}
      <SubmitButton disabled={noWinner}>Xác nhận kết quả</SubmitButton>
    </MutationForm>
  );
}
