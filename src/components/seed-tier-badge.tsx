export function SeedTierBadge({ tier }: { tier: number | null }) {
  return <span className="seed-tier-badge" data-seed-tier={tier || undefined}>
    {tier === null ? "Chưa có" : tier === 0 ? "Chưa rõ" : "Tier " + tier}
  </span>;
}
