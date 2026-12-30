export const sourceLabels = {
  MANUAL: "Nhập tay",
  AUTOMATIC: "Tự động",
  REVIEWED: "Đã đối chiếu",
};

export const receiptSources = {
  BANK_NOTIFICATION: "Thông báo ngân hàng",
  BANK_API: "API trực tiếp",
  ACB_EMAIL: "ACB · Email",
};

export function receiptLabel(source: string, bankCode: string | null) {
  if (source === "ACB_EMAIL") return receiptSources.ACB_EMAIL;
  const channel = source === "ACB_IOS" ? "BANK_NOTIFICATION" : source;
  if (channel !== "BANK_NOTIFICATION" && channel !== "BANK_API") return source;
  return [bankCode || (source === "ACB_IOS" ? "ACB" : null), receiptSources[channel]].filter(Boolean).join(" · ");
}

export function paymentDetails(inputSource: string, reviewed: boolean) {
  const source = inputSource === "ACB_IOS" ? "BANK_NOTIFICATION" : inputSource;
  if (source !== "BANK_NOTIFICATION" && source !== "BANK_API") throw new Error("Nguồn nhận tiền không hợp lệ.");
  const note = source === "BANK_API"
    ? (reviewed ? "Nộp qua API trực tiếp · Đã đối chiếu" : "Thành viên nộp qua API trực tiếp")
    : (reviewed ? "Chuyển khoản thủ công - Đã đối chiếu" : "Nộp qua QR tự động");
  return { source, channel: receiptSources[source], note };
}

// Display only: the edit form must keep the original ledger note.
export function displayTransactionNote(row: {
  source: string; kind: string; hasCreator: boolean; note: string | null;
}) {
  if (row.kind !== "MEMBER_PAYMENT" || row.source !== "ACB_IOS") return row.note;
  const legacyNote = row.hasCreator
    ? "Nộp qua ACB ONE (iOS) · Đã đối chiếu"
    : "Thành viên nộp qua ACB ONE (iOS)";
  const note = row.note?.trim();
  return note && note !== legacyNote ? row.note : paymentDetails(row.source, row.hasCreator).note;
}

export function bankSource(source: string) {
  return source === "ACB_IOS" || Object.hasOwn(receiptSources, source);
}

export function paymentSource(source: string, hasCreator: boolean) {
  if (!bankSource(source)) return "MANUAL";
  return hasCreator ? "REVIEWED" : "AUTOMATIC";
}
