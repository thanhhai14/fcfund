import { ImageResponse } from "next/og";
import { publicCup } from "@/lib/public-tournament";
import { formatDate } from "@/lib/format";
import { formats, schedule } from "@/lib/tournament";

export const dynamic = "force-dynamic";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const cup = await publicCup((await params).token);
  if (!cup) return new Response(null, { status: 404 });
  const { t } = cup;
  const { champion, complete } = schedule(t);
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
      background: "linear-gradient(120deg, #082e4b, #195c83)", padding: 70, color: "white", borderBottom: "20px solid #cf3765" }}>
      <div style={{ display: "flex", fontSize: 38, color: "#ffb8cf" }}>{cup.club} · {formatDate(cup.date)}</div>
      <div style={{ display: "flex", fontSize: cup.title.length > 46 ? 44 : 72, fontWeight: 700 }}>{cup.title}</div>
      <div style={{ display: "flex", fontSize: 34 }}>{formats[t.rules.format]} · Sân {t.rules.size} · {t.teams.length} đội · {t.teams.flatMap(s => s.players).length} cầu thủ</div>
      <div style={{ display: "flex", fontSize: 32, color: "#ffb8cf" }}>{complete ? "Vô địch · " + t.teams[champion].name : "Đội hình   /   Lịch đấu   /   Kết quả"}</div>
    </div>, size);
}
