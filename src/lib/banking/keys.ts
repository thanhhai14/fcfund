import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
export function hashBankKey(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
export function hasLegacyKey(clubId: string) {
  return process.env.ACB_IOS_CLUB_ID === clubId && /^[a-f0-9]{64}$/i.test(process.env.ACB_IOS_API_KEY ?? "");
}
export function legacyClub(key: string) {
  const id = process.env.ACB_IOS_CLUB_ID;
  if (!id || !hasLegacyKey(id)) return null;
  return timingSafeEqual(Buffer.from(hashBankKey(key)), Buffer.from(hashBankKey(process.env.ACB_IOS_API_KEY!))) ? id : null;
}
