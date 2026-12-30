export const ACB_HISTORY_PATH = "/transactions/reconciliation/history";
export const ACB_RECONCILIATION_CANCELLED = "REVIEW_CANCELLED";
export const ACB_RECONCILIATION_CANCEL_EVENT = "acb_reconciliation_cancelled";

export const ACB_IMPORT_STATUSES = {
  RECORDED: "Đã ghi nhận",
  REVIEWED: "Đã đối chiếu",
  LINKED: "Đã liên kết khoản nhập tay",
  REVIEW_REQUIRED: "Chờ đối chiếu",
  [ACB_RECONCILIATION_CANCELLED]: "Đã hủy đối chiếu",
  SIMULATED: "Mô phỏng",
  IGNORED: "Bỏ qua",
  REVERSED: "Đã hủy ghi nhận",
};

export function acbImportStatusLabel(status: string, source?: string) {
  if (status === "REVIEW_REQUIRED" && source === "ACB_EMAIL") return "Cần đối chiếu";
  return Object.hasOwn(ACB_IMPORT_STATUSES, status)
    ? ACB_IMPORT_STATUSES[status as keyof typeof ACB_IMPORT_STATUSES] : status;
}
