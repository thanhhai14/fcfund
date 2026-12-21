import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { acbEmailImports, acbEmailSettings, members } from "@/db/schema";
import { parseAcbNotification } from "@/lib/acb-notification-parser";
import { afterAcbIosPayment, recordAcbIosPayment } from "@/lib/acb-ios-payment";
import { ACB_HISTORY_PATH } from "@/lib/acb-import-history";

export const runtime = "nodejs";

const bodySchema = z.object({ notification: z.string().trim().min(1).max(4096) });

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export async function POST(request: Request) {
  if (process.env.FCFUND_PRE_CUTOVER === "1") return new Response(null, { status: 404 });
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
    if (!payment) return ignore("INVALID_CREDIT", "Không đọc được thông báo tiền vào hợp lệ");
    if (payment.account !== expectedAccount) return ignore("ACCOUNT_MISMATCH", "Sai tài khoản nhận ACB");
    // Personal payroll should never be stored or offered for reconciliation.
    if (payment.isPayroll) return { status: 200, body: { status: "IGNORED", reason: "PAYROLL_EXCLUDED" } };

    const live = settings.mode === "LIVE";
    // The bank notification reports local time with minute precision.
    const transactionAt = new Date(payment.transactionDate + "T" + payment.transactionTime + ":00+07:00");
    if (live && (!settings.iosActivatedAt || transactionAt < settings.iosActivatedAt)) {
      return ignore("BEFORE_ACTIVATION", "Giao dịch trước mốc bật ghi nhận iOS");
    }
    if (live && transactionAt.getTime() > now.getTime() + 300000) {
      return ignore("INVALID_TRANSACTION_TIME", "Thời điểm giao dịch ở tương lai");
    }

    const [member] = payment.reference ? await tx.select({ id: members.id, name: members.fullName }).from(members).where(and(
      eq(members.clubId, clubId.data), eq(members.status, "ACTIVE"), eq(members.paymentReference, payment.reference),
    )).limit(1) : [];

    const details = { amount: payment.amount, transactionDate: payment.transactionDate, transactionTime: payment.transactionTime };
    if (!member) {
      const status = live ? "REVIEW_REQUIRED" : "SIMULATED";
      const reason = payment.reference ? "Mã không khớp thành viên đang hoạt động" : "Thiếu mã hoặc mã thanh toán không hợp lệ";
      await tx.insert(acbEmailImports).values({
        ...history, status, reason: live ? reason : "Mô phỏng sẽ chờ đối chiếu: " + reason,
        amount: payment.amount, transactionDate: payment.transactionDate,
        content: [payment.transactionTime, payment.reconciliationMemo].filter(Boolean).join(" · "),
      });
      return { status: 200, pendingReview: live, body: { status, ...details, reviewRequired: true } };
    }

    const transactionId = live ? await recordAcbIosPayment(tx, {
      clubId: clubId.data, memberId: member.id, amount: payment.amount, transactionDate: payment.transactionDate,
    }) : undefined;
    const status = live ? "RECORDED" : "SIMULATED";
    await tx.insert(acbEmailImports).values({
      ...history, status, reason: live ? "Đã ghi nhận tiền nộp" : "Mô phỏng, chưa cộng tiền",
      memberId: member.id, amount: payment.amount, transactionDate: payment.transactionDate, transactionId,
    });
    return {
      status: 200, transactionId, memberId: member.id,
      body: { status, member: member.name, ...details },
    };
  });
  if (result.transactionId && result.memberId) {
    await afterAcbIosPayment(clubId.data, result.memberId, result.transactionId);
  } else {
    revalidatePath("/settings");
    revalidatePath(ACB_HISTORY_PATH);
    if (result.pendingReview) {
      revalidatePath("/transactions");
      revalidatePath("/transactions/reconciliation");
    }
  }
  return Response.json(result.body, { status: result.status });
}
