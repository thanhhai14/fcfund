"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { acbEmailImports, members } from "@/db/schema";
import { afterAcbIosPayment, pendingAcbIosPayment, recordAcbIosPayment } from "@/lib/acb-ios-payment";
import { PERMISSIONS } from "@/lib/constants";
import { requirePermission } from "@/lib/permissions";

const input = z.object({ id: z.uuid(), memberId: z.uuid() });

export async function confirmAcbReconciliation(formData: FormData) {
  const actor = await requirePermission(PERMISSIONS.PAYMENTS_MANAGE);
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

    const transactionId = await recordAcbIosPayment(tx, { clubId: actor.clubId, memberId, amount, transactionDate, actorId: actor.id });
    await tx.update(acbEmailImports).set({
      status: "RECORDED", reason: "Đã xác nhận đối chiếu · " + payment.reason, memberId, transactionId, updatedAt: new Date(),
    }).where(eq(acbEmailImports.id, id));
    return { ok: true, transactionId } as const;
  });

  if (!result.ok) return result;
  await afterAcbIosPayment(actor.clubId, memberId, result.transactionId);
  return { ok: true, message: "Đã xác nhận và ghi nhận tiền nộp." };
}
