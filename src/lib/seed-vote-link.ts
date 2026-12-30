export function seedVoteLink(value: unknown): value is string {
  return typeof value === "string" && /^\/seed-vote\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}
