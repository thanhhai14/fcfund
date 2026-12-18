import { randomInt } from "node:crypto";

const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const digits = "23456789";
const pick = (alphabet: string) => alphabet[randomInt(alphabet.length)];

export function newTournamentCode(): string {
  const pool = letters + digits;
  let code: string;
  do {
    code = pick(pool) + pick(pool) + pick(pool);
  } while (!/[A-Z]/.test(code) || !/[2-9]/.test(code));
  return code;
}

export function normalizeTournamentCode(value: string) {
  return /^[a-hj-np-z2-9]{3}$/i.test(value) && /[2-9]/.test(value) && /[a-z]/i.test(value)
    ? value.toUpperCase() : null;
}
