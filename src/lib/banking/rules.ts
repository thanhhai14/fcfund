import { z } from "zod";

export const operators = {
  prefix: "Bắt đầu bằng", suffix: "Kết thúc bằng", contains: "Chứa", exact: "Khớp chính xác",
};
export const ruleSchema = z.array(z.object({
  operator: z.enum(["prefix", "suffix", "contains", "exact"]),
  text: z.string().trim().min(1).max(120),
  enabled: z.boolean(),
})).max(20);
export type Rules = z.infer<typeof ruleSchema>;
export const defaultRules: Rules = [{ operator: "prefix", text: "HB LUONG THANG", enabled: true }];

function clean(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toUpperCase();
}

export function exclusionReason(content: string, rules: Rules) {
  const memo = clean(content);
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const value = clean(rule.text);
    if (rule.operator === "prefix" && value === "HB LUONG THANG") {
      if (/^HB LUONG THANG(?![\p{L}\p{N}_])/u.test(memo)) return "PAYROLL_EXCLUDED";
      continue;
    }
    if (rule.operator === "prefix" ? memo.startsWith(value)
      : rule.operator === "suffix" ? memo.endsWith(value)
      : rule.operator === "contains" ? memo.includes(value)
      : memo === value) return "RULE_EXCLUDED";
  }
  return null;
}

export function paymentReference(memo: string) {
  const markers = [...memo.matchAll(/\bFCF\b/gi)];
  return markers.length === 1
    ? /^FCF\s+([A-HJ-NP-Z2-9]{6})(?![\p{L}\p{N}_])/iu.exec(memo.slice(markers[0].index))?.[1].toUpperCase() ?? null
    : null;
}
