import type { CSSProperties } from "react";
import { teamColorForIndex } from "@/lib/constants";

export function cupTeamColorStyle(index: number, color?: string): CSSProperties {
  return { "--cup-team-color": color ?? teamColorForIndex(index + 1) } as CSSProperties;
}

export function CupTeamName({ team, index }: { team: { name: string; color?: string }; index: number }) {
  return <span className="cup-team-name" style={cupTeamColorStyle(index, team.color)}>{team.name}</span>;
}

export function CaptainBadge({ color, index }: { color?: string; index: number }) {
  const hex = color ?? teamColorForIndex(index + 1);
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const luminance = rgb.reduce((sum, n, i) => sum + [0.2126, 0.7152, 0.0722][i] *
    (n <= 10 ? n / 3294.6 : ((n / 255 + 0.055) / 1.055) ** 2.4), 0);
  const factor = luminance > 0.18 ? (0.18 / luminance) ** 0.5 : 1;
  return <span className="cup-captain" role="img" title="Đội trưởng" aria-label="Đội trưởng"
    style={{ backgroundColor: `rgb(${rgb.map(n => Math.floor(n * factor)).join(" ")})` }}>C</span>;
}
