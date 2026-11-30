import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { acbEmailImports, acbEmailSettings, activityLogs, fundCategories, fundTransactions, members } from "@/db/schema";
import { parseAcbNotification } from "@/lib/acb-notification-parser";
import { notifyUsers, userIdsForMembers } from "@/lib/push-notifications";

export const runtime = "nodejs";

const bodySchema = z.object({ notification: z.string().trim().min(1).max(4096) });

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export async function POST(request: Request) {
  const key = process.env.ACB_IOS_API_KEY;
  const clubId = z.uuid().safeParse(process.env.ACB_IOS_CLUB_ID);
  const authorization = request.headers.get("authorization");
  if (!key || !/^[a-f0-9]{64}$/i.test(key) || !clubId.success || !authorization
    || !timingSafeEqual(digest(authorization), digest("Bearer " + key))) {
    return Response.json({ status: "UNAUTHORIZED" }, { status: 401 });
  }

  const reader = request.body?.getReader();
  if (!reader) return Response.json({ status: "INVALID_PAYLOAD" }, { status: 400 });
  const decoder = new TextDecoder();
  let raw = "";
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16384) {
      await reader.cancel().catch(() => undefined);
      return Response.json({ status: "PAYLOAD_TOO_LARGE" }, { status: 413 });
    }
    raw += decoder.decode(value, { stream: true });
  }
  raw += decoder.decode();
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return Response.json({ status: "INVALID_PAYLOAD" }, { status: 400 }); }
  const input = bodySchema.safeParse(json);
  if (!input.success) return Response.json({ status: "INVALID_PAYLOAD" }, { status: 400 });

  const payment = parseAcbNotification(input.data.notification);
  const result = await db.transaction(async (tx) => {
    const [settings] = await tx.select().from(acbEmailSettings)
      .where(eq(acbEmailSettings.clubId, clubId.data)).for("update");
    const expectedAccount = settings?.accountPattern.replace(/\s/g, "") ?? "";
    if (!settings || !/^[0-9]+$/.test(expectedAccount)) {
      return { status: 409, body: { status: "CONFIGURATION_REQUIRED", reason: "ACB_ACCOUNT_REQUIRED" } };
    }
    if (settings.mode !== "SIMULATE" && settings.mode !== "LIVE") {
      return { status: 403, body: { status: "DISABLED" } };
    }

    const now = new Date();
    const history = { clubId: clubId.data, messageId: randomUUID(), mailbox: "ios", source: "ACB_IOS", receivedAt: now };
    async function ignore(reason: string, description: string) {
      await tx.insert(acbEmailImports).values({ ...history, status: "IGNORED", reason: description });
      return { status: 200, body: { status: "IGNORED", reason } };
    }
    if (!payment) return ignore("INVALID_CREDIT_OR_REFERENCE", "Thông báo tiền vào hoặc mã thanh toán không hợp lệ");
    if (payment.account !== expectedAccount) return ignore("ACCOUNT_MISMATCH", "Sai tài khoản nhận ACB");

    const live = settings.mode === "LIVE";
    // The bank notification reports local time with minute precision.
    const transactionAt = new Date(payment.transactionDate + "T" + payment.transactionTime + ":00+07:00");
    if (live && (!settings.iosActivatedAt || transactionAt < settings.iosActivatedAt)) {
      return ignore("BEFORE_ACTIVATION", "Giao dịch trước mốc bật ghi nhận iOS");
    }
    if (live && transactionAt.getTime() > now.getTime() + 300000) {
      return ignore("INVALID_TRANSACTION_TIME", "Thời điểm giao dịch ở tương lai");
    }

    const [member] = await tx.select({ id: members.id, name: members.fullName }).from(members).where(and(
      eq(members.clubId, clubId.data), eq(members.status, "ACTIVE"), eq(members.paymentReference, payment.reference),
    )).limit(1);
    if (!member) return ignore("UNKNOWN_MEMBER", "Không tìm thấy thành viên đang hoạt động");

    let transactionId: string | undefined;
    if (live) {
      const [category] = await tx.select({ id: fundCategories.id }).from(fundCategories).where(and(
        eq(fundCategories.clubId, clubId.data), eq(fundCategories.isSystem, true), eq(fundCategories.direction, "IN"),
      )).limit(1);
      const [record] = await tx.insert(fundTransactions).values({
        clubId: clubId.data, memberId: member.id, direction: "IN", kind: "MEMBER_PAYMENT",
        source: "ACB_IOS", amount: payment.amount, transactionDate: payment.transactionDate,
        note: "Thành viên nộp qua ACB ONE (iOS)", categoryId: category?.id,
      }).returning();
      transactionId = record.id;
      await tx.insert(activityLogs).values({
        clubId: clubId.data, entityType: "fund_transaction", entityId: record.id, action: "CREATE",
        afterData: record, message: "ACB ONE (iOS) tự động ghi nhận tiền thành viên nộp",
      });
    }
    const status = live ? "RECORDED" : "SIMULATED";
    await tx.insert(acbEmailImports).values({
      ...history, status, reason: live ? "Đã ghi nhận tiền nộp" : "Mô phỏng, chưa cộng tiền",
      memberId: member.id, amount: payment.amount, transactionDate: payment.transactionDate, transactionId,
    });
    return {
      status: 200, transactionId, memberId: member.id,
      body: { status, member: member.name, amount: payment.amount,
        transactionDate: payment.transactionDate, transactionTime: payment.transactionTime },
    };
  });
  if (result.transactionId && result.memberId) {
    try {
      await notifyUsers({
        clubId: clubId.data, userIds: await userIdsForMembers(clubId.data, [result.memberId]),
        type: "MEMBER_PAYMENT_RECORDED", title: "Đã ghi nhận tiền nộp",
        body: "Khoản tiền bạn nộp đã được ghi nhận vào quỹ.", url: "/reports",
        entityType: "fund_transaction", entityId: result.transactionId,
        dedupeKey: "MEMBER_PAYMENT_RECORDED:" + result.transactionId,
      });
      for (const path of ["/transactions", "/reports", "/dashboard", "/members/" + result.memberId]) revalidatePath(path);
    } catch { /* The payment is already committed. */ }
  }
  return Response.json(result.body, { status: result.status });
}
