export const sourceLabels = {
  MANUAL: "Nhập tay",
  AUTOMATIC: "Tự động",
  REVIEWED: "Đã đối chiếu",
};

export function bankSource(source: string) {
  return ["ACB_IOS", "ACB_EMAIL", "BANK_API"].includes(source);
}

export function paymentSource(source: string, hasCreator: boolean) {
  if (!bankSource(source)) return "MANUAL";
  return hasCreator ? "REVIEWED" : "AUTOMATIC";
}
