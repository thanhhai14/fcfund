"use client";

import { useMemo, useState } from "react";
import { CollectionToolbar, normalizeSearch } from "@/components/collection-controls";
import { InfoTooltip } from "@/components/info-tooltip";
import { MemberAvatar, MemberIdentity } from "@/components/member-identity";
import { SettingsSubgroup } from "@/components/settings-group";
import { SeedTierBadge } from "@/components/seed-tier-badge";
import { Icon } from "@/components/icon";

export type Player = {
  id: string;
  name: string;
  avatar: number | null;
  goalkeeper: boolean;
  result: import("@/lib/seed-poll-preview").PollResult | null;
};
type Rating = { voter: string; target: string; tier: number };

export function RatingLine({player, senderId, target, tier, preview}: {
  player: Player; senderId: string; target: Player; tier: number; preview: boolean;
}) {
  const secondary = target.id === senderId ? "Tự đánh giá · Không tính" :
    target.result?.flagged.includes(senderId) ?
    <InfoTooltip className="poll-excluded" label={"Lý do loại điểm của " + target.name}
      content={`Điểm cách trung vị ${target.result.median} ít nhất 3 Tier, trong khi ít nhất 80% đánh giá nằm trong khoảng ±1 Tier quanh trung vị.`}>
      <Icon name="info" /> Điểm lệch · {preview ? "Tạm không tính" : "Không tính"}
    </InfoTooltip> : undefined;
  return <div>
    <MemberIdentity name={player.name} memberId={player.id} avatarVersion={player.avatar} compact
      nameBadge={player.goalkeeper ? <span className="poll-gk">GK</span> : undefined} secondary={secondary} />
    <SeedTierBadge tier={tier} />
  </div>;
}

function SubmittedRow({ sender, mine, players, scores, preview }: {
  preview: boolean; sender: Player; mine: boolean; players: Player[]; scores: Map<string, number>;
}) {
  const [open, setOpen] = useState(false);
  const unknown = Array.from(scores.values()).filter(tier => tier === 0).length;
  return <SettingsSubgroup name="seed-vote-submitted" onToggle={event => setOpen(event.currentTarget.open)}
    icon={<MemberAvatar name={sender.name} memberId={sender.id} avatarVersion={sender.avatar} />}
    title={sender.name} badge={mine ? "Bạn" : undefined} positive={mine}
    description={`${scores.size - unknown} đánh giá · ${unknown} chưa rõ`}>
    {open && <div className="poll-status-list">
      {players.map(player => {
        const tier = scores.get(player.id);
        if (tier === undefined) return null;
        return <RatingLine key={player.id} player={player} senderId={sender.id} target={player} tier={tier} preview={preview} />;
      })}
    </div>}
  </SettingsSubgroup>;
}

export function SubmittedBallots({ players, ratings, viewer, preview }: {
  preview: boolean; players: Player[]; ratings: Rating[]; viewer: string | null;
}) {
  const [query, setQuery] = useState("");
  const { roster, byVoter } = useMemo(() => {
    const byVoter = new Map<string, Map<string, number>>();
    for (const {voter, target, tier} of ratings) {
      const scores = byVoter.get(voter) ?? new Map<string, number>();
      scores.set(target, tier);
      byVoter.set(voter, scores);
    }
    const roster = [...players].sort((a,b) => a.name.localeCompare(b.name, "vi") || a.id.localeCompare(b.id));
    return { roster, byVoter };
  }, [players, ratings]);
  const search = normalizeSearch(query).replaceAll("đ", "d");
  const visible = roster.filter(p => byVoter.has(p.id) && normalizeSearch(p.name).replaceAll("đ", "d").includes(search))
    .sort((a,b) => Number(b.id === viewer) - Number(a.id === viewer));
  return <section className="panel form-stack seed-badges poll-reviews">
    <h2>Phiếu đã gửi <span className="subgroup-badge" role="status">{search ? visible.length + "/" : ""}{byVoter.size}</span></h2>
    <CollectionToolbar query={query} onQueryChange={setQuery} placeholder="Tìm người gửi phiếu…" count={visible.length} countLabel={visible.length+" phiếu"} />
    {!visible.length && <p className="collection-empty">Không tìm thấy người gửi phiếu.</p>}
    {visible.map(p => <SubmittedRow preview={preview} key={p.id} sender={p} mine={p.id === viewer} players={roster} scores={byVoter.get(p.id)!} />)}
  </section>;
}
