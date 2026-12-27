"use server";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { clubs, members } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { currentMemberBalances } from "@/lib/current-member-balance";
import { todayInTimezone } from "@/lib/format";
import { canViewMyFund } from "@/lib/permissions";
import { parsePositiveVnd } from "@/lib/positive-vnd";
import { buildDebtTransferContent, buildVietQrQuickLink } from "@/lib/vietqr";

export async function prepareFundQr(amountText: string, expectedDebt: number) {
  const user = await requireUser();
  const memberId = user.memberId;
  if (!memberId || !await canViewMyFund(memberId)) return { error: "Bạn không có quyền xem quỹ cá nhân." };
  const [record] = await db.select({
    memberName: members.fullName, paymentReference: members.paymentReference, clubName: clubs.name,
    timezone: clubs.timezone, bankBin: clubs.bankBin, bankName: clubs.bankName, bankCode: clubs.bankCode,
    bankAccountNumber: clubs.bankAccountNumber, bankAccountHolder: clubs.bankAccountHolder,
  }).from(members).innerJoin(clubs, eq(members.clubId, clubs.id))
    .where(and(eq(members.id, memberId), eq(members.clubId, user.clubId))).limit(1);
  if (!record) return { error: "Không tìm thấy hồ sơ thành viên." };
  const balance = (await currentMemberBalances(user.clubId, record.timezone, memberId)).get(memberId) ?? 0;
  if (balance >= 0 || expectedDebt !== -balance) {
    return { error: "Số dư đã thay đổi. Hãy tải lại trang để xem số tiền mới nhất." };
  }
  const amount = parsePositiveVnd(amountText, -balance);
  if (!amount) return { error: "Số tiền phải là số nguyên dương và không vượt quá số còn nợ." };
  const { bankBin, bankAccountNumber, bankAccountHolder } = record;
  const transferContent = buildDebtTransferContent({ ...record, paymentDate: todayInTimezone(record.timezone) });
  if (process.env.FCFUND_REHEARSAL === "1") {
    return { amount, transferContent, demo: true as const };
  }
  if (!bankBin || !bankAccountNumber || !bankAccountHolder) {
    return { error: "Đội chưa cấu hình đủ thông tin nhận tiền. Vui lòng liên hệ Thủ quỹ." };
  }
  try {
    const url = buildVietQrQuickLink({ bankBin, bankAccountNumber, bankAccountHolder, amount, transferContent });
    return { amount, transferContent, demo: false as const, url, bankAccountNumber, bankAccountHolder,
      bank: record.bankName || record.bankCode || bankBin };
  } catch {
    return { error: "Thông tin nhận tiền chưa hợp lệ. Vui lòng liên hệ Thủ quỹ." };
  }
}
