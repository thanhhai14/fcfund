import type { ComponentProps } from "react";
import { ACTIVE_SEED_TIERS, SEED_LABELS } from "@/lib/seed-tier";

export function SeedTierSelect({ emptyLabel, allowEmpty = false, ...props }: ComponentProps<"select"> & {
  emptyLabel: string;
  allowEmpty?: boolean;
}) {
  return <select {...props}>
    <option value="" disabled={!allowEmpty}>{emptyLabel}</option>
    {ACTIVE_SEED_TIERS.map((tier) => <option key={tier} value={tier}>{SEED_LABELS[tier]}</option>)}
  </select>;
}
