import { z } from "zod";
import { paymentReference, exclusionReason, type Rules } from "./rules";
import { accountNumber } from "./registry";

export const directSchema = z.strictObject({
  eventId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/),
  bankCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,24}$/),
  accountNumber: z.string().trim().regex(/^[A-Za-z0-9]{1,80}$/),
  amount: z.number().int().positive().safe(),
  direction: z.literal("IN"),
  currency: z.literal("VND"),
  occurredAt: z.iso.datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t))).transform(t => new Date(t).toISOString()),
  description: z.string().trim().min(1).max(4096).refine(s => !s.includes("\0")).transform(s => s.normalize("NFC").replace(/\s+/g, " ")),
});
export type DirectReceipt = z.infer<typeof directSchema>;

type Destination = Parameters<typeof accountNumber>[0];
export function directReady(bank: Destination) {
  return !!bank.bankCode && /^\d{6}$/.test(bank.bankBin ?? "") && /^[a-z0-9]{1,80}$/i.test(accountNumber(bank));
}

export function analyzeDirect(bank: Destination, data: DirectReceipt, rules: Rules) {
  if (!directReady(bank) || bank.bankCode !== data.bankCode || accountNumber(bank) !== data.accountNumber) {
    return { error: "ACCOUNT_MISMATCH" } as const;
  }
  const excluded = exclusionReason(data.description, rules);
  if (excluded) return { error: excluded } as const;
  if (/(?:…|\.{3})$/.test(data.description)) return { error: "MISSING_DESCRIPTION" } as const;
  const local = new Date(Date.parse(data.occurredAt) + 7 * 3600000).toISOString();
  return { payment: {
    amount: data.amount, transactionDate: local.slice(0, 10), transactionTime: local.slice(11, 19),
    reference: paymentReference(data.description),
    reconciliationMemo: data.description.replace(/\d{7,}/g, digits => "••••" + digits.slice(-4)).slice(0, 500),
  } } as const;
}
