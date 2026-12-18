import { get } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { avatars } from "@/db/schema";
import { publicCup } from "@/lib/public-tournament";

export async function GET(_: Request, { params }: { params: Promise<{ token: string; asset: string }> }) {
  const { token, asset } = await params;
  const cup = await publicCup(token);
  const missing = () => new Response(null, { status: 404 });
  if (!cup) return missing();
  let url = cup.logo;
  if (asset !== "logo") {
    if (!/^\d+-\d+$/.test(asset)) return missing();
    const [team, index] = asset.split("-").map(Number);
    const player = cup.t.teams[team]?.players[index];
    if (!player) return missing();
    const [avatar] = await db.select({ url: avatars.blobUrl }).from(avatars)
      .where(and(eq(avatars.clubId, cup.clubId), eq(avatars.memberId, player.id)));
    url = avatar?.url;
  }
  if (!url) return missing();
  try {
    const image = await get(url, { access: url.includes(".private.blob.vercel-storage.com") ? "private" : "public" });
    if (!image || image.statusCode !== 200 || !/^image\/(png|jpeg|webp|gif|avif)$/i.test(image.blob.contentType)) return missing();
    return new Response(image.stream, { headers: {
      "Content-Type": image.blob.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch { return missing(); }
}
