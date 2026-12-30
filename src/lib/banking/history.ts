export const BANK_HISTORY_PATH = "/transactions/reconciliation/history";
export const BANK_RECONCILIATION_CANCELLED = "REVIEW_CANCELLED";
export const BANK_RECONCILIATION_CANCEL_EVENT = "acb_reconciliation_cancelled";

export const BANK_IMPORT_STATUSES = {
  RECORDED: "Đã ghi nhận",
  REVIEWED: "Đã đối chiếu",
  LINKED: "Đã liên kết khoản nhập tay",
  REVIEW_REQUIRED: "Chờ đối chiếu",
  [BANK_RECONCILIATION_CANCELLED]: "Đã hủy đối chiếu",
  SIMULATED: "Mô phỏng",
  IGNORED: "Bỏ qua",
  REVERSED: "Đã hủy ghi nhận",
};

export function bankImportStatusLabel(status: string, source?: string) {
  if (status === "REVIEW_REQUIRED" && source === "ACB_EMAIL") return "Cần đối chiếu";
  return Object.hasOwn(BANK_IMPORT_STATUSES, status)
    ? BANK_IMPORT_STATUSES[status as keyof typeof BANK_IMPORT_STATUSES] : status;
}
