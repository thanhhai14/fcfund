"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { acbEmailImports, activityLogs, members } from "@/db/schema";
import { afterAcbIosPayment, pendingAcbIosPayment, recordAcbIosPayment } from "@/lib/acb-ios-payment";
import { ACB_HISTORY_PATH, ACB_RECONCILIATION_CANCEL_EVENT, ACB_RECONCILIATION_CANCELLED } from "@/lib/acb-import-history";
import { PERMISSIONS } from "@/lib/constants";
import { linkManual } from "@/lib/banking/reconciliation";
import { requirePermission } from "@/lib/permissions";

const input = z.object({ id: z.uuid(), memberId: z.uuid() });
const cancellationInput = z.object({ id: z.uuid(), reason: z.string().trim().min(1).max(500) });

export async function cancelAcbReconciliation(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.PAYMENTS_MANAGE);
  const selection = cancellationInput.safeParse({ id: formData.get("id"), reason: formData.get("reason") });
  if (!selection.success) return { ok: false, message: "Vui lòng nhập lý do hủy (tối đa 500 ký tự)." };
  const { id, reason } = selection.data;

  const cancelled = await db.transaction(async (tx) => {
    // The conditional update locks the same row as confirmation and rechecks its pending status.
    const [entry] = await tx.update(acbEmailImports).set({
      status: ACB_RECONCILIATION_CANCELLED, reviewedBy: actor.id, reviewedAt: new Date(), reason, updatedAt: new Date(),
    }).where(and(eq(acbEmailImports.id, id), pendingAcbIosPayment(actor.clubId)))
      .returning({ id: acbEmailImports.id });
    if (!entry) return false;

    await tx.insert(activityLogs).values({
      clubId: actor.clubId, entityType: ACB_RECONCILIATION_CANCEL_EVENT, entityId: entry.id, action: "UPDATE",
      actorId: actor.id, message: "Hủy đối chiếu giao dịch ngân hàng",
      beforeData: { status: "REVIEW_REQUIRED" },
      afterData: { status: ACB_RECONCILIATION_CANCELLED, reason, actorName: actor.displayName },
    });
    return true;
  });

  if (!cancelled) return { ok: false, message: "Khoản này không còn chờ đối chiếu." };
  for (const path of ["/transactions", "/transactions/reconciliation", ACB_HISTORY_PATH, "/settings"]) revalidatePath(path);
  return { ok: true, message: "Đã hủy đối chiếu. Sổ quỹ không thay đổi." };
}

export async function confirmAcbReconciliation(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.PAYMENTS_MANAGE);
  if (formData.has("transactionId") && formData.get("transactionId") !== "new") {
    return { ok: false, message: "Hãy chọn liên kết hoặc xác nhận đây là khoản mới." };
  }
  const selection = input.safeParse({ id: formData.get("id"), memberId: formData.get("memberId") });
  if (!selection.success) return { ok: false, message: "Vui lòng chọn thành viên trong danh sách." };
  const { id, memberId } = selection.data;

  const result = await db.transaction(async (tx) => {
    const [payment] = await tx.select().from(acbEmailImports)
      .where(and(eq(acbEmailImports.id, id), pendingAcbIosPayment(actor.clubId))).for("update");
    if (!payment) return { ok: false, message: "Khoản này không còn chờ đối chiếu." } as const;

    const { amount, transactionDate } = payment;
    if (amount == null || !Number.isSafeInteger(amount) || amount <= 0 || !transactionDate) {
      return { ok: false, message: "Khoản tiền thiếu số tiền hoặc ngày giao dịch hợp lệ." } as const;
    }

    const [member] = await tx.select({ id: members.id }).from(members).where(and(
      eq(members.id, memberId), eq(members.clubId, actor.clubId), eq(members.status, "ACTIVE"),
    )).for("share");
    if (!member) return { ok: false, message: "Thành viên không hoạt động hoặc không thuộc đội." } as const;

    const transactionId = await recordAcbIosPayment(tx, { clubId: actor.clubId, memberId, amount, transactionDate, actorId: actor.id, source: payment.source });
    await tx.update(acbEmailImports).set({
      status: "REVIEWED", reviewedBy: actor.id, reviewedAt: new Date(), reason: "Đã xác nhận đối chiếu · " + payment.reason, memberId, transactionId, updatedAt: new Date(),
    }).where(eq(acbEmailImports.id, id));
    return { ok: true, transactionId } as const;
  });

  if (!result.ok) return result;
  await afterAcbIosPayment(actor.clubId, memberId, result.transactionId);
  return { ok: true, message: "Đã xác nhận và ghi nhận tiền nộp." };
}

export async function linkBankPayment(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.PAYMENTS_MANAGE);
  const selection = input.extend({ transactionId: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!selection.success) return { ok: false, message: "Chọn thành viên và khoản nhập tay." };
  const linked = await db.transaction(tx => linkManual(tx, actor, selection.data));
  if (!linked) return { ok: false, message: "Khoản không còn phù hợp hoặc đã được xử lý. Hãy tải lại trang." };
  for (const path of ["/transactions", "/transactions/reconciliation", ACB_HISTORY_PATH, "/settings"]) revalidatePath(path);
  return { ok: true, message: "Đã liên kết. Sổ quỹ không thay đổi." };
}
