import "server-only";
import { cache } from "react";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { clubs, tournaments, tournamentLinks } from "@/db/schema";
import { normalizeTournamentCode } from "./tournament-code";

function shared(code: string) {
  return db.select({
    code: tournamentLinks.code, revision: tournaments.revision,
    title: tournaments.title, date: tournaments.startsOn, club: clubs.name,
    clubId: clubs.id, logo: clubs.logoUrl, t: tournaments.state,
  }).from(tournamentLinks)
    .innerJoin(tournaments, eq(tournamentLinks.tournamentId, tournaments.id))
    .innerJoin(clubs, eq(tournaments.clubId, clubs.id))
    .where(and(eq(tournamentLinks.code, code), sql`${tournaments.state}->>'confirmed' = 'true'`))
    .as("shared");
}

export const publicCup = cache(async (token: string) => {
  const code = normalizeTournamentCode(token);
  if (!code) return null;
  const [cup] = await db.select().from(shared(code));
  return cup ?? null;
});

export async function publicRevision(token: string) {
  const code = normalizeTournamentCode(token);
  if (!code) return null;
  const cup = shared(code);
  const [row] = await db.select({ revision: cup.revision }).from(cup);
  return row ?? null;
}
