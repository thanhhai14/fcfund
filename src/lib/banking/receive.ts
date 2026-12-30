import { randomUUID } from "node:crypto";
import { and, eq, count, gte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { bankReceipts, bankReceiptSettings, members, clubs, users, fundTransactions } from "@/db/schema";
import { accountNumber, bankReader, notificationReady } from "@/lib/banking/registry";
import { hashBankKey, legacyClub } from "@/lib/banking/keys";
import { afterBankPayment, recordBankPayment } from "@/lib/banking/payment";
import { availablePayment } from "@/lib/banking/reconciliation";
import { analyzeNotification, errors } from "@/lib/banking/analyze";
import { notifyUsers } from "@/lib/push-notifications";
import { BANK_HISTORY_PATH } from "@/lib/banking/history";

import { directSchema, analyzeDirect } from "./direct";

const bodySchema = z.strictObject({ notification: z.string().trim().min(1).max(4096) });

export async function receive(request: Request, allowDirect: boolean) {
  if (process.env.FCFUND_PRE_CUTOVER === "1") return new Response(null, { status: 404 });
  const key = request.headers.get("authorization")?.match(/^Bearer ((?:fcf_direct_)?[a-f0-9]{64})$/i)?.[1];
  if (!key) return Response.json({ status: "UNAUTHORIZED" }, { status: 401 });
  const hash = hashBankKey(key);
  const direct = key.startsWith("fcf_direct_");
  if (direct && !allowDirect) return Response.json({ status: "DISABLED" }, { status: 403 });
  const legacyId = direct ? null : legacyClub(key);
  const [owner] = await db.select({ id: bankReceiptSettings.clubId }).from(bankReceiptSettings)
    .where(eq(direct ? bankReceiptSettings.directKeyHash : bankReceiptSettings.notificationKeyHash, hash)).limit(1);
  const clubId = z.uuid().safeParse(owner?.id ?? legacyId);
  if (!clubId.success) {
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
  const input = direct ? directSchema.safeParse(json) : bodySchema.safeParse(json);
  if (!input.success) return Response.json({ status: "INVALID_PAYLOAD" }, { status: 400 });


  const data = input.data;
  const result = await db.transaction(async (tx) => {
    const [club] = await tx.select().from(clubs).where(eq(clubs.id, clubId.data)).for("share");
    const [settings] = await tx.select().from(bankReceiptSettings)
      .where(eq(bankReceiptSettings.clubId, clubId.data)).for("update");
    const authorized = settings && (direct ? settings.directKeyHash === hash :
      settings.notificationKeyHash === hash || (settings.legacyIosEnabled && legacyId === clubId.data));
    if (!authorized) return { status: 401, body: { status: "UNAUTHORIZED" } };
    if (settings.receiptChannel !== (direct ? "DIRECT" : "NOTIFICATION") ||
        !["SIMULATE", "LIVE"].includes(settings.mode)) {
      return { status: 403, body: { status: "DISABLED" } };
    }
    const expectedAccount = accountNumber(club);
    if (!direct && !bankReader(club.bankCode, club.bankBin).supported) {
      return { status: 409, body: { status: "UNSUPPORTED_BANK" } };
    }
    if ((!direct && !notificationReady(club)) || settings.accountPattern.replace(/\s/g, "") !== expectedAccount) {
      return { status: 409, body: { status: "CONFIGURATION_REQUIRED", reason: direct ? "ACCOUNT_REQUIRED" : "ACB_ACCOUNT_REQUIRED" } };
    }
    const now = new Date();
    const live = settings.mode === "LIVE";
    const analysis = "notification" in data
      ? analyzeNotification(club, data.notification, settings.exclusionRules, live ? { activatedAt: settings.receiptActivatedAt, now } : undefined)
      : analyzeDirect(club, data, settings.exclusionRules);
    const history = { accountSuffix: expectedAccount.slice(-4), bankCode: club.bankCode, clubId: clubId.data,
      messageId: randomUUID() as string, mailbox: "notification", source: direct ? "BANK_API" : "BANK_NOTIFICATION",
      receivedAt: now, fingerprint: null as string | null };
    if (analysis.error) {
      const reason = analysis.error;
      if (!direct && reason !== "PAYROLL_EXCLUDED" && reason !== "RULE_EXCLUDED" && reason !== "MISSING_DESCRIPTION") {
        await tx.insert(bankReceipts).values({ ...history, status: "IGNORED", reason: errors[reason] });
      }
      return { status: 200, warn: live && reason === "MISSING_DESCRIPTION", body: { status: "IGNORED", reason } };
    }
    if ("eventId" in data) {
      // Existing UNIQUE(club_id, mailbox, message_id) isolates account + mode, independent of key rotation.
      history.mailbox = "direct:" + settings.mode + ":" + hashBankKey(JSON.stringify([data.bankCode, expectedAccount]));
      history.messageId = data.eventId;
      history.fingerprint = hashBankKey(JSON.stringify(data));
      const [previous] = await tx.select().from(bankReceipts).where(and(
        eq(bankReceipts.clubId, clubId.data), eq(bankReceipts.mailbox, history.mailbox),
        eq(bankReceipts.messageId, data.eventId))).limit(1);
      if (previous) {
        if (previous.fingerprint !== history.fingerprint) return { status: 409, body: { status: "EVENT_CONFLICT" } };
        return { status: 200, body: { status: previous.status, replayed: true,
          ...(previous.status === "REVIEW_REQUIRED" || previous.status === "SIMULATED" && previous.content ? { reviewRequired: true } : {}) } };
      }
      const date = new Date(data.occurredAt);
      if (live && (!settings.receiptActivatedAt || date < settings.receiptActivatedAt)) {
        return { status: 200, body: { status: "IGNORED", reason: "BEFORE_ACTIVATION" } };
      }
      if (date.getTime() > now.getTime() + 300000) {
        return { status: 200, body: { status: "IGNORED", reason: "INVALID_TRANSACTION_TIME" } };
      }
      const [recent] = await tx.select({ n: count() }).from(bankReceipts).where(and(
        eq(bankReceipts.clubId, clubId.data), eq(bankReceipts.source, "BANK_API"),
        gte(bankReceipts.createdAt, new Date(now.getTime() - 60000))));
      if (recent.n >= 30) return { status: 429, body: { status: "RATE_LIMITED" } };
    }
    await tx.update(bankReceiptSettings).set({ lastReceivedAt: now }).where(eq(bankReceiptSettings.clubId, clubId.data));
    const { payment } = analysis;
    const [member] = payment.reference ? await tx.select({ id: members.id, name: members.fullName }).from(members).where(and(
      eq(members.clubId, clubId.data), eq(members.status, "ACTIVE"), eq(members.paymentReference, payment.reference),
    )).limit(1) : [];

    const details = { amount: payment.amount, transactionDate: payment.transactionDate, transactionTime: payment.transactionTime };
    const [candidate] = member ? await tx.select({ id: fundTransactions.id }).from(fundTransactions)
      .where(and(availablePayment(tx, clubId.data), eq(fundTransactions.memberId, member.id),
        eq(fundTransactions.amount, payment.amount), eq(fundTransactions.transactionDate, payment.transactionDate))).limit(1) : [];
    if (!member || candidate) {
      const status = live ? "REVIEW_REQUIRED" : "SIMULATED";
      const reason = candidate ? "Đã có khoản nhập tay cùng ngày và số tiền. Kiểm tra trước khi ghi thêm."
        : payment.reference ? "Mã không khớp thành viên đang hoạt động" : "Thiếu mã hoặc mã thanh toán không hợp lệ";
      await tx.insert(bankReceipts).values({
        ...history, memberId: member?.id, status, reason: live ? reason : "Mô phỏng sẽ chờ đối chiếu: " + reason,
        amount: payment.amount, transactionDate: payment.transactionDate,
        content: [payment.transactionTime, payment.reconciliationMemo].filter(Boolean).join(" · "),
      });
      return { status: 200, pendingReview: live, body: { status, ...details, reviewRequired: true } };
    }

    const transactionId = live ? await recordBankPayment(tx, {
      source: history.source, clubId: clubId.data, memberId: member.id, amount: payment.amount, transactionDate: payment.transactionDate,
    }) : undefined;
    const status = live ? "RECORDED" : "SIMULATED";
    await tx.insert(bankReceipts).values({
      ...history, status, reason: live ? "Đã ghi nhận tiền nộp" : "Mô phỏng, chưa cộng tiền",
      memberId: member.id, amount: payment.amount, transactionDate: payment.transactionDate, transactionId,
    });
    return {
      status: 200, transactionId, memberId: member.id,
      body: { status, ...(!direct ? { member: member.name } : {}), ...details },
    };
  });
  if (result.warn) {
    const admins = await db.select({ id: users.id }).from(users).where(and(
      eq(users.clubId, clubId.data), eq(users.role, "ADMIN"), eq(users.isActive, true)));
    await notifyUsers({
      clubId: clubId.data, userIds: admins.map(admin => admin.id), type: "BANK_NOTIFICATION_WARNING",
      title: "Thông báo ngân hàng thiếu nội dung",
      body: "Chưa ghi quỹ. Hãy kiểm tra thông báo gốc và cấu hình API nhận tiền.",
      url: "/settings", dedupeKey: "BANK_MISSING:" + clubId.data + ":" + Math.floor(Date.now() / 3600000),
    });
  }
  if (result.transactionId && result.memberId) {
    await afterBankPayment(clubId.data, result.memberId, result.transactionId);
  } else {
    revalidatePath("/settings");
    revalidatePath(BANK_HISTORY_PATH);
    if (result.pendingReview) {
      revalidatePath("/transactions");
      revalidatePath("/transactions/reconciliation");
    }
  }
  return Response.json(result.body, { status: result.status });
}
