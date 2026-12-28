import { getAvatar } from "@/lib/avatar-assets";
import { get } from "@/lib/asset-storage";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { avatars } from "@/db/schema";
import { publicCup } from "@/lib/public-tournament";
import { bannerResponse } from "@/lib/tournament-banner";

export async function GET(request: Request, { params }: { params: Promise<{ token: string; asset: string }> }) {
  const { token, asset } = await params;
  const cup = await publicCup(token);
  const missing = () => new Response(null, { status: 404 });
  if (!cup) return missing();
  if (asset === "banner") return bannerResponse(cup.t.banner);
  if (asset.startsWith("team-")) {
    const key = asset.slice(5);
    return bannerResponse(cup.t.confirmed ? cup.t.teams.find(team => team.logo?.key === key)?.logo : undefined);
  }
  let url = cup.logo;
  if (asset !== "logo") {
    const match = /^(roster|\d+)-(\d+)$/.exec(asset);
    if (!match) return missing();
    const [, team, index] = match;
    const player = cup.t.confirmed ? cup.t.teams[Number(team)]?.players[Number(index)]
      : team === "roster" ? cup.t.roster[Number(index)] : undefined;
    if (!player) return missing();
    const [avatar] = await db.select({ url: avatars.blobUrl }).from(avatars)
      .where(and(eq(avatars.clubId, cup.clubId), eq(avatars.memberId, player.id)));
    url = avatar?.url;
  }
  if (!url) return missing();
  try {
    const access = url.includes(".private.blob.vercel-storage.com") ? "private" : "public";
    const image = asset === "logo" ? await get(url, { access }) : await getAvatar(request, url, { access });
    if (!image || image.statusCode !== 200 || !/^image\/(png|jpeg|webp|gif|avif)$/i.test(image.blob.contentType)) return missing();
    return new Response(image.stream, { headers: {
      "Content-Type": image.blob.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch { return missing(); }
}
