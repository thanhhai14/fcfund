import { SEED_WEIGHT, type SeedTier } from "./seed-tier";

export type DefaultSeedReviewRow = {
  id: string;
  name: string;
  tier: SeedTier | null;
  suggestedTier: SeedTier | null;
  updatedAt: string | null;
};

export type DefaultSeedEdit = { tier: SeedTier | null; revision: string | null };

export function initialDefaultSeed(row: DefaultSeedReviewRow) {
  // A previously saved null explicitly marks "no default", so do not suggest again.
  return row.updatedAt === null ? row.suggestedTier : row.tier;
}

export function getDefaultSeedEdit(row: DefaultSeedReviewRow, edit: DefaultSeedEdit | undefined) {
  return edit?.revision === row.updatedAt ? edit : undefined;
}

export function defaultSeedPendingChanges(rows: DefaultSeedReviewRow[], edits: Record<string, DefaultSeedEdit>) {
  return rows.flatMap((row) => {
    const edit = getDefaultSeedEdit(row, edits[row.id]);
    const tier = edit ? edit.tier : initialDefaultSeed(row);
    if (row.updatedAt === null ? !edit && tier === null : tier === row.tier) return [];
    return [{ memberId: row.id, tier, revision: row.updatedAt }];
  });
}

export function compareDefaultSeedRows(a: DefaultSeedReviewRow, b: DefaultSeedReviewRow) {
  const weight = (row: DefaultSeedReviewRow) => { const tier = initialDefaultSeed(row); return tier ? SEED_WEIGHT[tier] : 0; };
  return weight(b) - weight(a) || a.name.localeCompare(b.name, "vi") || a.id.localeCompare(b.id);
}
