import { parseAcbNotification } from "./parsers/acb";

// Offline rehearsal catalogue. Production lists banks from VietQR.
export const rehearsalBanks = [
  ["ACB", "970416", "ACB"], ["MB", "970422", "MB Bank"],
  ["VPB", "970432", "VPBank"], ["VCB", "970436", "Vietcombank"],
  ["BIDV", "970418", "BIDV"], ["TCB", "970407", "Techcombank"],
] as const;

const unsupported = { supported: false, label: "Chưa hỗ trợ", parse: null } as const;
const readers = new Map(rehearsalBanks.map(([code, bin]) => [
  code + ":" + bin, code === "ACB"
    ? { supported: true, label: "ACB ONE · Hỗ trợ", parse: parseAcbNotification } as const
    : unsupported,
]));

export function bankReader(code?: string | null, bin?: string | null) {
  return readers.get(code + ":" + bin) ?? unsupported;
}

type Bank = { bankCode: string | null; bankBin: string | null; bankAccountNumber: string | null };

export function accountNumber(bank: Bank) {
  return bank.bankAccountNumber?.replace(/\s/g, "") ?? "";
}

export function notificationReady(bank: Bank) {
  return bankReader(bank.bankCode, bank.bankBin).supported && /^\d+$/.test(accountNumber(bank));
}
