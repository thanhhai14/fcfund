import { bankReader, accountNumber, notificationReady } from "./registry";
import { exclusionReason, paymentReference, type Rules } from "./rules";

export const errors = {
  UNSUPPORTED_BANK: "Ngân hàng chưa có bộ đọc thông báo.",
  ACB_ACCOUNT_REQUIRED: "Chưa có tài khoản nhận hợp lệ.",
  INVALID_CREDIT: "Không đọc được một giao dịch tiền vào hợp lệ.",
  ACCOUNT_MISMATCH: "Không khớp tài khoản nhận.",
  PAYROLL_EXCLUDED: "Đã loại trừ theo quy tắc.",
  RULE_EXCLUDED: "Đã loại trừ theo quy tắc.",
  MISSING_DESCRIPTION: "Nội dung giao dịch bị thiếu hoặc bị cắt. Admin cần kiểm tra.",
  BEFORE_ACTIVATION: "Giao dịch trước mốc bật ghi nhận.",
  INVALID_TRANSACTION_TIME: "Thời điểm giao dịch ở tương lai.",
};

export function analyzeNotification(bank: Parameters<typeof accountNumber>[0], text: string, rules: Rules,
  live?: { activatedAt: Date | null; now: Date }) {
  const reader = bankReader(bank.bankCode, bank.bankBin);
  if (!reader.supported) return { error: "UNSUPPORTED_BANK" } as const;
  if (!notificationReady(bank)) return { error: "ACB_ACCOUNT_REQUIRED" } as const;
  const payment = reader.parse(text);
  if (!payment) return { error: "INVALID_CREDIT" } as const;
  if (payment.account !== accountNumber(bank)) return { error: "ACCOUNT_MISMATCH" } as const;
  const excluded = exclusionReason(payment.content, rules);
  if (excluded) return { error: excluded } as const;
  if (payment.incomplete) return { error: "MISSING_DESCRIPTION" } as const;
  const { amount, transactionDate, transactionTime, reconciliationMemo } = payment;
  if (live) {
    const date = new Date(transactionDate + "T" + transactionTime + ":00+07:00");
    if (!live.activatedAt || date < live.activatedAt) return { error: "BEFORE_ACTIVATION" } as const;
    if (date.getTime() > live.now.getTime() + 300000) return { error: "INVALID_TRANSACTION_TIME" } as const;
  }
  return { payment: { amount, transactionDate, transactionTime, reconciliationMemo,
    reference: paymentReference(payment.transferMemo) } } as const;
}
