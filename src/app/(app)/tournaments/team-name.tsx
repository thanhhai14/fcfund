import type { CSSProperties } from "react";
import { teamColorForIndex } from "@/lib/constants";

export function cupTeamColorStyle(index: number): CSSProperties {
  return { "--cup-team-color": teamColorForIndex(index + 1) } as CSSProperties;
}

export function CupTeamName({ name, index }: { name: string; index: number }) {
  return <span className="cup-team-name" style={cupTeamColorStyle(index)}>{name}</span>;
}
