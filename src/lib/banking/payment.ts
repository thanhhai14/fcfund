import "server-only";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { activityLogs, fundCategories, fundTransactions } from "@/db/schema";
import { notifyUsers, userIdsForMembers } from "@/lib/push-notifications";
import { BANK_HISTORY_PATH } from "./history";
import { paymentDetails } from "./source";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function recordBankPayment(tx: Transaction, input: {
  clubId: string;
  memberId: string;
  amount: number;
  transactionDate: string;
  actorId?: string;
  source: string;
}) {
  const { clubId, memberId, amount, transactionDate, actorId } = input;
  const [category] = await tx.select({ id: fundCategories.id }).from(fundCategories).where(and(
    eq(fundCategories.clubId, clubId), eq(fundCategories.isSystem, true), eq(fundCategories.direction, "IN"),
  )).limit(1);
  const { source, channel, note } = paymentDetails(input.source, !!actorId);
  const [record] = await tx.insert(fundTransactions).values({
    clubId, memberId, amount, transactionDate, direction: "IN", kind: "MEMBER_PAYMENT", source,
    note, categoryId: category?.id, createdBy: actorId,
  }).returning();
  await tx.insert(activityLogs).values({
    clubId, entityType: "fund_transaction", entityId: record.id, action: "CREATE", actorId, afterData: record,
    message: actorId ? "Xác nhận đối chiếu tiền nộp " + channel : channel + " tự động ghi nhận tiền thành viên nộp",
  });
  return record.id;
}

export async function afterBankPayment(clubId: string, memberId: string, transactionId: string) {
  for (const path of ["/transactions", "/transactions/reconciliation", BANK_HISTORY_PATH, "/reports", "/dashboard", "/members/" + memberId, "/settings"]) {
    revalidatePath(path);
  }
  try {
    await notifyUsers({
      clubId, userIds: await userIdsForMembers(clubId, [memberId]),
      type: "MEMBER_PAYMENT_RECORDED", title: "Đã ghi nhận tiền nộp",
      body: "Khoản tiền bạn nộp đã được ghi nhận vào quỹ.", url: "/reports",
      entityType: "fund_transaction", entityId: transactionId,
      dedupeKey: "MEMBER_PAYMENT_RECORDED:" + transactionId,
    });
  } catch { /* A notification failure must not affect the committed payment. */ }
}
