import { and, eq, inArray, isNull, notExists, sql } from "drizzle-orm";
import type { db } from "@/db";
import { bankReceipts as imports, activityLogs, fundTransactions as fund, members } from "@/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function pendingPayment(clubId: string) {
  return and(eq(imports.clubId, clubId), inArray(imports.source, ["ACB_IOS", "BANK_NOTIFICATION", "BANK_API"]),
    eq(imports.status, "REVIEW_REQUIRED"), isNull(imports.transactionId));
}

export function manualPayment(clubId: string) {
  return and(eq(fund.clubId, clubId), eq(fund.kind, "MEMBER_PAYMENT"), eq(fund.direction, "IN"),
    eq(fund.source, "MANUAL"), isNull(fund.deletedAt));
}

export function availablePayment(query: Tx | typeof db, clubId: string) {
  return and(manualPayment(clubId), notExists(query.select({ one: sql`1` }).from(imports)
    .where(eq(imports.transactionId, fund.id))));
}

export async function linkManual(tx: Tx, actor: { id: string; clubId: string },
  input: { id: string; memberId: string; transactionId: string }) {
  const { id, memberId, transactionId } = input;
  const { clubId } = actor;
  const [entry] = await tx.select().from(imports)
    .where(and(eq(imports.id, id), pendingPayment(clubId))).for("update");
  if (!entry?.amount || !entry.transactionDate) return false;
  const [member] = await tx.select({ id: members.id }).from(members).where(and(
    eq(members.id, memberId), eq(members.clubId, clubId), eq(members.status, "ACTIVE"))).for("share");
  if (!member) return false;
  const [target] = await tx.select({ id: fund.id }).from(fund).where(and(manualPayment(clubId),
    eq(fund.id, transactionId), eq(fund.memberId, memberId), eq(fund.amount, entry.amount))).for("update");
  if (!target) return false;
  // Re-read after the lock: another pending receipt could have claimed this payment.
  const [claimed] = await tx.select({ id: imports.id }).from(imports).where(eq(imports.transactionId, transactionId)).limit(1);
  if (claimed) return false;
  const now = new Date();
  await tx.update(imports).set({ status: "LINKED", linkedManual: true, memberId, transactionId,
    reason: "Liên kết khoản nhập tay · " + entry.reason, reviewedBy: actor.id, reviewedAt: now, updatedAt: now })
    .where(eq(imports.id, id));
  await tx.insert(activityLogs).values({ clubId, entityType: "bank_reconciliation", entityId: id,
    actorId: actor.id, action: "UPDATE", beforeData: { status: entry.status, memberId: entry.memberId },
    afterData: { status: "LINKED", memberId, transactionId }, message: "Liên kết khoản nhập tay, không cộng tiền" });
  return true;
}
