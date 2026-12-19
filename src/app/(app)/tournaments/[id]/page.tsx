import { and, asc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/db";
import { avatars, memberDefaultSeeds, memberProfiles, members, tournaments } from "@/db/schema";
import { PERMISSIONS } from "@/lib/constants";
import { can, requirePermission } from "@/lib/permissions";
import { formats, schedule } from "@/lib/tournament";
import { formatDate } from "@/lib/format";
import { Icon } from "@/components/icon";
import { TournamentHero } from "@/components/tournament-banner";
import { Board } from "../board";
import { tournamentLinks } from "@/db/schema";
import { ShareCup } from "../share-cup";
import { getRequestOrigin } from "@/lib/request-origin";
import { updateTournament } from "../actions";
import { ChangePlayer, TournamentManagement } from "../management";

export default async function TournamentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission(PERMISSIONS.TOURNAMENTS_VIEW);
  const { id } = await params;
  if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) notFound();
  const [row] = await db
    .select()
    .from(tournaments)
    .where(and(eq(tournaments.clubId, user.clubId), eq(tournaments.id, id)));
  if (!row) notFound();
  const manage = await can(PERMISSIONS.TOURNAMENTS_MANAGE);
  if (!manage && !row.state.confirmed) notFound();
  const t = row.state,
    r = t.rules;
  const action = updateTournament.bind(null, id, row.revision);
  const squadIds = [...new Set([...t.teams, ...t.draw].flatMap(team => team.players.map(p => p.id)))];
  const shirts = squadIds.length ? await db
    .select({ id: members.id, number: memberProfiles.shirtNumber })
    .from(members)
    .innerJoin(memberProfiles, eq(memberProfiles.memberId, members.id))
    .where(and(eq(members.clubId, user.clubId), inArray(members.id, squadIds))) : [];
  const [link] = manage ? await db.select({ code: tournamentLinks.code })
    .from(tournamentLinks).where(eq(tournamentLinks.tournamentId, id)) : [];
  const available = manage ? await db
    .select({ id: members.id, name: members.fullName, tier: memberDefaultSeeds.seedTier,
      positions: memberProfiles.desiredPositions, avatar: avatars.updatedAt })
    .from(members)
    .leftJoin(memberDefaultSeeds, eq(memberDefaultSeeds.memberId, members.id))
    .leftJoin(memberProfiles, eq(memberProfiles.memberId, members.id))
    .leftJoin(avatars, eq(avatars.memberId, members.id))
    .where(and(eq(members.clubId, user.clubId), eq(members.status, "ACTIVE")))
    .orderBy(asc(members.fullName)) : [];
  const roster = new Map(t.roster.map(player => [player.id, player]));
  const choices = [...available.map(player => roster.get(player.id) ?? {
    id: player.id, name: player.name, avatar: player.avatar?.getTime() ?? null,
    tier: player.tier ?? "", keeper: player.positions?.includes("GOALKEEPER") ?? false,
  }), ...t.roster.filter(player => !available.some(entry => entry.id === player.id))];
  const played = new Set(schedule(t).games.filter(game => game.result).flatMap(game => game.sides));
  return (
    <>
      <Link className="button secondary" href="/tournaments">
        ← Giải đấu
      </Link>
      <TournamentHero src={`/api/tournaments/${id}/banner`} banner={t.banner} title={row.title} decoration={<Icon name="trophy" />}>
        <small>
          {formatDate(row.startsOn)} {r.venue && " · " + r.venue}
        </small>
        <h1>{row.title}</h1>
        <p>
          {formats[r.format]} · Sân {r.size} · {r.count} đội · {t.roster.length} cầu thủ
        </p>
      </TournamentHero>
      {manage && <ShareCup action={action} url={link ? (await getRequestOrigin()) + "/t/" + link.code : ""} />}
      <Board
        key={t.confirmed ? "confirmed-" + t.order.length + "-" + Object.keys(t.results).length : "draft-" + (t.drawRevision ?? 0)}
        t={t}
        shirts={Object.fromEntries(shirts.map(p => [p.id, p.number]))}
        admin={user.role === "ADMIN"}
        manage={manage}
        action={action}
        revision={row.revision}
        setupEditor={manage && !t.confirmed && <TournamentManagement key={row.revision} action={action}
          players={choices} selectedIds={t.roster.map(player => player.id)} hasDraw={t.teams.length > 0} />}
        playerEditor={manage && t.confirmed && !!t.order.length && <ChangePlayer key={row.revision} action={action}
          teams={t.teams.map((team, index) => ({
          index, name: team.name, color: team.color, players: team.players.map(p => ({ id: p.id, name: p.name, keeper: p.keeper })),
          blocked: played.has(index),
        }))}
        outsiders={available.filter(player => !roster.has(player.id) &&
          !t.teams.some(team => team.players.some(p => p.id === player.id))).map(player => ({
            id: player.id, name: player.name, avatarVersion: player.avatar?.getTime() ?? null,
          }))} />}
      />
    </>
  );
}
