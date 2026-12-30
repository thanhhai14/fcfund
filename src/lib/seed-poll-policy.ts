// Recorded in the closing audit event. Access always requires the same club.
export const seedPollPolicy = {
  outliers: "exclude",
  visibility: "club-submitted",
  minimum: 10,
  consensusPercent: 80,
  outlierDistance: 3,
} as const;
