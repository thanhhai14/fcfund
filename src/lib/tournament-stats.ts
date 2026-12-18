import { fine, type Tournament } from "./tournament";

export function tournamentStats(t: Tournament) {
  const players = t.teams.flatMap((team, teamIndex) =>
    team.players.map((p, position) => ({ ...p, position, team: team.name, teamIndex, goals: 0, assists: 0, own: 0, yellow: 0, red: 0, fee: 0 })),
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
  return players.sort((a, b) => b.goals - a.goals || b.assists - a.assists);
}
