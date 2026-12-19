import { squadShirtLabel, type SquadProfile } from "@/lib/tournament";
import { InfoTooltip } from "./info-tooltip";

export function SquadPlayerMeta({ profile, keeper, tierLabel }: {
  profile?: SquadProfile;
  keeper: boolean;
  tierLabel?: string;
}) {
  const shirt = squadShirtLabel(profile?.shirt, keeper);
  const nickname = profile?.nickname;
  const compact = [tierLabel, squadShirtLabel(profile?.shirt, false)].filter(Boolean).join(" · ");
  return <span className="cup-player-meta">
    {tierLabel && <span className="cup-inline-tier">{compact}{nickname && " · "}</span>}
    {shirt && <span className="cup-shirt">{shirt}{nickname && " · "}</span>}
    {nickname && <InfoTooltip content={nickname} label={`Biệt danh: ${nickname}`} className="cup-nickname">
      {nickname}
    </InfoTooltip>}
  </span>;
}
