import { seedPollPolicy } from "./seed-poll-policy";
export const MIN_RATINGS = seedPollPolicy.minimum;

export function roundedTier(sum: number, count: number) {
  if (!count) return null;
  return Math.floor(sum / count) + Number(100 * (sum % count) > 55 * count);
}

// One pass over scores from other people. Never discard an entire ballot.
export function scoreSeed(memberId: string, ratings: { voterId: string; tier: number }[]) {
  const votes = ratings.filter(r => r.voterId !== memberId && r.tier !== 0);
  const values = votes.map(r => r.tier).sort((a,b) => a-b);
  const n = values.length;
  const median = n ? (values[Math.floor((n-1)/2)] + values[Math.floor(n/2)]) / 2 : null;
  const consensus = n >= MIN_RATINGS && median !== null &&
    values.filter(v => Math.abs(v - median) <= 1).length * 100 >= n * seedPollPolicy.consensusPercent;
  const flagged = consensus && median !== null
    ? votes.filter(r => Math.abs(r.tier - median) >= seedPollPolicy.outlierDistance).map(r => r.voterId) : [];
  const valid = votes.filter(r => !flagged.includes(r.voterId));
  const sum = valid.reduce((s, r) => s + r.tier, 0);
  const count = valid.length;
  const distribution = Array.from({ length: 7 }, (_, i) => valid.filter(r => r.tier === i+1).length);
  return { median, flagged, count, sum, distribution,
    tier: count >= MIN_RATINGS ? roundedTier(sum, count) : null };
}
