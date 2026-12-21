import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tournaments } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { PERMISSIONS } from "@/lib/constants";
import { bannerResponse } from "@/lib/tournament-banner";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || !z.uuid().safeParse(id).success || !(await can(PERMISSIONS.TOURNAMENTS_VIEW)))
    return new Response(null, { status: 404 });
  const [row] = await db.select({ state: tournaments.state }).from(tournaments)
    .where(and(eq(tournaments.id, id), eq(tournaments.clubId, user.clubId)));
  if (!row || (!row.state.confirmed && !(await can(PERMISSIONS.TOURNAMENTS_MANAGE))))
    return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const key = query.get("logo");
  if (key !== null) return bannerResponse(row.state.confirmed ? row.state.teams.find(team => team.logo?.key === key)?.logo : undefined);
  return bannerResponse(row.state.banner, query.has("thumb") ? "thumb" : "full");
}
