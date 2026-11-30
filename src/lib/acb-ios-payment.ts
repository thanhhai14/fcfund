import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { acbEmailImports, activityLogs, fundCategories, fundTransactions } from "@/db/schema";
import { notifyUsers, userIdsForMembers } from "@/lib/push-notifications";
import { ACB_HISTORY_PATH } from "@/lib/acb-import-history";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export function pendingAcbIosPayment(clubId: string) {
  return and(eq(acbEmailImports.clubId, clubId), eq(acbEmailImports.source, "ACB_IOS"),
    eq(acbEmailImports.status, "REVIEW_REQUIRED"), isNull(acbEmailImports.transactionId));
}

export async function recordAcbIosPayment(tx: Transaction, input: {
  clubId: string;
  memberId: string;
  amount: number;
  transactionDate: string;
  actorId?: string;
}) {
  const { clubId, memberId, amount, transactionDate, actorId } = input;
  const [category] = await tx.select({ id: fundCategories.id }).from(fundCategories).where(and(
    eq(fundCategories.clubId, clubId), eq(fundCategories.isSystem, true), eq(fundCategories.direction, "IN"),
  )).limit(1);
  const note = actorId ? "Nộp qua ACB ONE (iOS) · Đã đối chiếu" : "Thành viên nộp qua ACB ONE (iOS)";
  const [record] = await tx.insert(fundTransactions).values({
    clubId, memberId, amount, transactionDate, direction: "IN", kind: "MEMBER_PAYMENT", source: "ACB_IOS",
    note, categoryId: category?.id, createdBy: actorId,
  }).returning();
  await tx.insert(activityLogs).values({
    clubId, entityType: "fund_transaction", entityId: record.id, action: "CREATE", actorId, afterData: record,
    message: actorId ? "Xác nhận đối chiếu tiền nộp ACB ONE (iOS)" : "ACB ONE (iOS) tự động ghi nhận tiền thành viên nộp",
  });
  return record.id;
}

export async function afterAcbIosPayment(clubId: string, memberId: string, transactionId: string) {
  for (const path of ["/transactions", "/transactions/reconciliation", ACB_HISTORY_PATH, "/reports", "/dashboard", "/members/" + memberId, "/settings"]) {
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
