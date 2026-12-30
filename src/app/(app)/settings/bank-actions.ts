"use server";

import { randomBytes } from "node:crypto";
import { formatMoney } from "@/lib/format";
import { defaultRules, ruleSchema } from "@/lib/banking/rules";
import { directReady, directSchema, analyzeDirect } from "@/lib/banking/direct";
import { analyzeNotification, errors } from "@/lib/banking/analyze";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { members, clubs, bankReceiptSettings, activityLogs } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { hasLegacyKey, hashBankKey } from "@/lib/banking/keys";
import { accountNumber, notificationReady } from "@/lib/banking/registry";

export async function saveBankSettings(form: FormData) {
  const actor = await requireUser();
  if (actor.role !== "ADMIN") throw new Error("Chỉ Admin được cấu hình tích hợp.");
  const clubId = actor.clubId;
  const op = form.get("operation");
  const failure = (message: string) => ({ ok: false, message });
  if (op !== "save" && op !== "rotate" && op !== "revoke") return failure("Thao tác không hợp lệ.");
  const result = await db.transaction(async tx => {
    const [club] = await tx.select().from(clubs).where(eq(clubs.id, clubId)).for("update");
    const [before] = await tx.select().from(bankReceiptSettings).where(eq(bankReceiptSettings.clubId, clubId)).for("update");
    if (!club || form.get("version") !== club.updatedAt.toISOString() + "/" + (before?.updatedAt.toISOString() ?? "")) {
      return failure("Cấu hình đã thay đổi. Hãy tải lại trang.");
    }
    const mode = op === "save" ? form.get("mode") : op === "rotate" ? "SIMULATE" : "OFF";
    if (mode !== "LIVE" && mode !== "SIMULATE" && mode !== "OFF") return failure("Chế độ không hợp lệ.");
    const channel = form.get("channel");
    if (channel !== "DIRECT" && channel !== "NOTIFICATION") return failure("Kênh chưa hỗ trợ.");
    const direct = channel === "DIRECT";
    const legacy = (direct || op === "save") && !!before?.legacyIosEnabled;
    const secret = op === "rotate" ? (direct ? "fcf_direct_" : "") + randomBytes(32).toString("hex") : null;
    const existingHash = direct ? before?.directKeyHash : before?.notificationKeyHash;
    const hash = secret ? hashBankKey(secret) : op === "save" ? existingHash ?? null : null;
    if (mode !== "OFF") {
      if (direct ? !directReady(club) : !notificationReady(club)) return failure("Cần cấu hình tài khoản phù hợp với kênh đã chọn.");
      if (!hash && !(!direct && legacy && hasLegacyKey(clubId))) return failure("Hãy tạo khóa API trước.");
    }
    const now = new Date();
    const values = {
      mode, receiptChannel: channel, legacyIosEnabled: legacy, emailEnabled: false,
      ...(direct ? { directKeyHash: hash } : { notificationKeyHash: hash }),
      accountPattern: accountNumber(club), updatedAt: now,
      receiptActivatedAt: mode === "LIVE" ? (before?.mode === "LIVE" && before.receiptChannel === channel ? before.receiptActivatedAt ?? now : now) : null,
    };
    await tx.insert(bankReceiptSettings).values({ ...values, clubId, mailbox: "" })
      .onConflictDoUpdate({ target: bankReceiptSettings.clubId, set: values });
    await tx.insert(activityLogs).values({ clubId, entityType: "bank_settings", entityId: clubId, action: "UPDATE",
      actorId: actor.id, afterData: { operation: op, mode, channel }, message: "Cập nhật API nhận tiền" });
    return { ok: true, message: secret ? "Đã tạo khóa và chuyển sang mô phỏng." : op === "revoke" ? "Đã thu hồi khóa và tắt API." : "Đã lưu cấu hình.", secret };
  });
  if (result.ok) revalidatePath("/settings");
  return result;
}

export async function saveBankRules(form: FormData) {
  const actor = await requireUser();
  if (actor.role !== "ADMIN") throw new Error("Chỉ Admin được cấu hình tích hợp.");
  const clubId = actor.clubId;
  const raw = form.get("rules");
  if (typeof raw !== "string" || raw.length > 12000) return { ok: false, message: "Danh sách không hợp lệ." };
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return { ok: false, message: "Dữ liệu không hợp lệ." }; }
  const parsed = ruleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Tối đa 20 quy tắc, mỗi nội dung từ 1 đến 120 ký tự." };
  const saved = await db.transaction(async tx => {
    const [current] = await tx.select().from(bankReceiptSettings).where(eq(bankReceiptSettings.clubId, clubId)).for("update");
    if (!current || current.updatedAt.toISOString() !== form.get("version")) return false;
    await tx.update(bankReceiptSettings).set({ exclusionRules: parsed.data, updatedAt: new Date() })
      .where(eq(bankReceiptSettings.clubId, clubId));
    await tx.insert(activityLogs).values({ clubId, entityType: "bank_settings", entityId: clubId, action: "UPDATE",
      actorId: actor.id, afterData: { enabled: parsed.data.filter(r => r.enabled).length },
      message: "Cập nhật quy tắc loại trừ ngân hàng" });
    return true;
  });
  if (saved) revalidatePath("/settings");
  return { ok: saved, message: saved ? "Đã lưu quy tắc." : "Cấu hình đã thay đổi. Hãy tải lại trang." };
}

export async function previewBankNotification(form: FormData) {
  const actor = await requireUser();
  if (actor.role !== "ADMIN") throw new Error("Chỉ Admin được kiểm tra mẫu.");
  const text = form.get("notification");
  if (typeof text !== "string" || !text.trim() || text.length > 4096) return { ok: false, message: "Mẫu không hợp lệ." };
  const [club] = await db.select().from(clubs).where(eq(clubs.id, actor.clubId));
  const [settings] = await db.select().from(bankReceiptSettings).where(eq(bankReceiptSettings.clubId, actor.clubId));
  const rules = settings?.exclusionRules ?? defaultRules;
  const analyze = () => {
    if (settings?.receiptChannel !== "DIRECT") return analyzeNotification(club, text, rules);
    try {
      const parsed = directSchema.safeParse(JSON.parse(text));
      return parsed.success ? analyzeDirect(club, parsed.data, rules) : null;
    } catch { return null; }
  };
  const analysis = analyze();
  if (!analysis) return { ok: false, message: "JSON không hợp lệ. Kiểm tra các trường theo mẫu." };
  if (analysis.error) return { ok: false, message: errors[analysis.error] };
  const p = analysis.payment;
  const [member] = p.reference ? await db.select({ name: members.fullName }).from(members).where(and(
    eq(members.clubId, actor.clubId), eq(members.status, "ACTIVE"), eq(members.paymentReference, p.reference))) : [];
  const decision = member ? "Nhận diện: " + member.name : "Cần đối chiếu";
  return { ok: true, message: [decision, p.reference || "Không có mã hợp lệ", formatMoney(p.amount), p.transactionDate, p.transactionTime].join(" · ") };
}
