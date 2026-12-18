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
  return bannerResponse(row.state.banner, new URL(request.url).searchParams.has("thumb") ? "thumb" : "full");
}
