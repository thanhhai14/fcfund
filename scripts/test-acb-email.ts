import assert from "node:assert/strict";
import { displayTransactionNote, paymentDetails, paymentSource, receiptLabel } from "../src/lib/banking/source";

const legacy = { kind: "MEMBER_PAYMENT", source: "ACB_IOS", hasCreator: false, note: null };
for (const hasCreator of [false, true]) {
  const old = hasCreator ? "Nộp qua ACB ONE (iOS) · Đã đối chiếu" : "Thành viên nộp qua ACB ONE (iOS)";
  const expected = hasCreator ? "Chuyển khoản thủ công - Đã đối chiếu" : "Nộp qua QR tự động";
  for (const note of [null, "", "  ", old]) {
    assert.equal(displayTransactionNote({ ...legacy, hasCreator, note }), expected);
  }
  const custom = old + " · Quỹ tháng 12";
  assert.equal(displayTransactionNote({ ...legacy, hasCreator, note: custom }), custom);
}
for (const source of ["MANUAL", "BANK_API", "ACB_EMAIL", "BANK_NOTIFICATION"]) {
  assert.equal(displayTransactionNote({ ...legacy, source }), null);
}
assert.equal(displayTransactionNote({ ...legacy, kind: "OTHER_INCOME" }), null);

for (const source of ["ACB_IOS", "BANK_NOTIFICATION"]) {
  assert.equal(paymentDetails(source, false).note, "Nộp qua QR tự động");
  assert.equal(paymentDetails(source, true).note, "Chuyển khoản thủ công - Đã đối chiếu");
  assert.equal(paymentDetails(source, true).source, "BANK_NOTIFICATION");
  assert.equal(paymentSource(source, true), "REVIEWED");
  assert.equal(paymentSource(source, false), "AUTOMATIC");
  assert.equal(receiptLabel(source, "ACB"), "ACB · Thông báo ngân hàng");
}
assert.equal(paymentDetails("BANK_API", false).note, "Thành viên nộp qua API trực tiếp");
assert.throws(() => paymentDetails("MANUAL", true));
import { ACB_SUBJECT, emailHash, hasAcbAuthentication, normalizeSubject, parseAcbEmail } from "../src/lib/acb-email-parser";
import { analyzeNotification } from "../src/lib/banking/analyze";
import { defaultRules } from "../src/lib/banking/rules";
import { parseAcbNotification } from "../src/lib/banking/parsers/acb";
import { bankReader, notificationReady, rehearsalBanks } from "../src/lib/banking/registry";

const body = `Kính gửi Quý khách hàng.
ACB trân trọng thông báo tài khoản xxxxx1234 của Quý khách đã thay đổi số dư như sau:
Số dư mới của tài khoản trên là: 602,903.00 VND tính đến 13/11/2026.
Giao dịch mới nhất:Ghi có +10,000.00 VND.
Nội dung giao dịch: FCF A7K9P2 THANH HAI.
Cảm ơn Quý khách hàng.`;
const parsed = parseAcbEmail(body);
assert.deepEqual(parsed, { amount: 10000, account: "xxxxx1234", transactionDate: "2026-11-13", content: "FCF A7K9P2 THANH HAI", reference: "A7K9P2" });
assert.equal(parseAcbEmail(body.replace("Ghi có +10,000.00", "Ghi nợ -10,000.00")), null);
assert.equal(parseAcbEmail(body.replace("FCF A7K9P2 THANH HAI", "HB LUONG THANG 10/2026")), null);
assert.equal(parseAcbEmail(body.replace("FCF A7K9P2", "FCF A7K9P2 FCF CDEFGH")), null);
assert.equal(parseAcbEmail(body.replace("10,000.00", "10,000.50")), null);
assert.equal(parseAcbEmail(body.replace("10,000.00", "10,00.00")), null);
assert.equal(parseAcbEmail(body.replace("13/11/2026", "31/02/2026")), null);
assert.equal(parseAcbEmail(body.replace("13/11/2026", "13/13/2026")), null);
assert.equal(parseAcbEmail(body.replace("+10,000.00", "+0.00")), null);
assert.equal(parseAcbEmail(body.replace("A7K9P2", "A7K9P")), null);
assert.equal(parseAcbEmail(body.replace("A7K9P2", "A7K9P22")), null);
assert.equal(parseAcbEmail(body.replace("FCF A7K9P2", "fcf a7k9p2"))?.reference, "A7K9P2");
assert.equal(normalizeSubject(` ${ACB_SUBJECT} `), ACB_SUBJECT);
assert.notEqual(normalizeSubject(`Fwd: ${ACB_SUBJECT}`), ACB_SUBJECT);
assert.notEqual(normalizeSubject(ACB_SUBJECT.toLowerCase()), ACB_SUBJECT);
const auth = "mx.google.com; dkim=pass header.i=@acb.com.vn header.s=mail; dmarc=pass header.from=acb.com.vn";
assert.equal(hasAcbAuthentication([auth]), true);
assert.equal(hasAcbAuthentication([auth.replace("dkim=pass", "dkim=fail")]), false);
assert.equal(hasAcbAuthentication([auth.replace("mx.google.com", "attacker.example")]), false);
assert.equal(hasAcbAuthentication([auth.replaceAll("acb.com.vn", "acb.com.vn.evil.example")]), false);
assert.equal(hasAcbAuthentication([]), false);
assert.equal(emailHash("secret").length, 64);
const gmailBody = body
  .replace("602,903.00 VND tính đến 13/11/2026.", "*602,903.00 VND* tính đến *13/11/2026*.")
  .replace("Ghi có +10,000.00 VND.", "Ghi có *+10,000.00 VND*.")
  .replace("FCF A7K9P2 THANH HAI.", "*MBVCB.123456.FCF A7K9P2 THANH HAI.CT TU TEST*.");
assert.deepEqual(parseAcbEmail(gmailBody), {
  amount: 10000,
  account: "xxxxx1234",
  transactionDate: "2026-11-13",
  content: "MBVCB.123456.FCF A7K9P2 THANH HAI.CT TU TEST",
  reference: "A7K9P2",
});
assert.equal(parseAcbEmail(gmailBody.replace("*+10,000.00 VND*", "*-10,000.00 VND*")), null);
assert.equal(parseAcbEmail(gmailBody.replace("*13/11/2026*", "*31/02/2026*")), null);
assert.equal(parseAcbEmail(gmailBody.replace("*+10,000.00 VND*", "*+10,000.00 VND")), null);
assert.equal(parseAcbEmail(gmailBody.replace("*+10,000.00 VND*", "*+10,000.50 VND*")), null);
assert.equal(parseAcbEmail(gmailBody.replace("xxxxx1234", "**xxxxx1234**"))?.account, "xxxxx1234");
const notification = "ACB: TK 12345678(VND) + 10,000 luc 10:28 30/11/2026. So du 34,303. GD: MBVCB.123456789.FCF A7K9P2 TEST.CT tu 123456789012 TEST";
const bank = { bankCode: "ACB", bankBin: "970416", bankAccountNumber: "12345678" };
const analyze = (text: string) => analyzeNotification(bank, text, defaultRules);
const ios = analyze(notification).payment;
assert.equal(ios?.reference, "A7K9P2");
assert.equal(ios?.transactionDate, "2026-11-30");
assert.equal(ios?.transactionTime, "10:28");
assert.equal(ios?.amount, 10000);
assert.equal(analyze(notification).error, undefined);
for (const memo of ["HB LUONG THANG 10/2026", "hb luong\n  thang 10/2026", "HB LUONG THANG FCF A7K9P2"]) {
  assert.equal(analyze(notification.replace(/GD: .*/, "GD: " + memo)).error, "PAYROLL_EXCLUDED");
}
for (const memo of ["HB LUONG THANGBON", "dong quy HB LUONG THANG 10/2026", "FCF A7K9P2 HB LUONG THANG"]) {
  assert.equal(analyze(notification.replace(/GD: .*/, "GD: " + memo)).error, undefined);
}
assert.ok(ios?.reconciliationMemo.includes("••••9012"));
assert.doesNotMatch(ios!.reconciliationMemo, /123456789|34,303/);
assert.deepEqual(analyze(notification.split(". So du")[0]), { error: "MISSING_DESCRIPTION" });
assert.deepEqual(analyze(notification.split("GD:")[0] + "GD: ..."), { error: "MISSING_DESCRIPTION" });
assert.deepEqual(analyze(notification.replace("12345678(VND)", "001(VND)")), { error: "ACCOUNT_MISMATCH" });
for (const operator of ["prefix", "contains", "suffix", "exact"] as const) {
  const rule = { operator, text: "tiền riêng", enabled: true };
  const text = notification.replace(/GD: .*/, "GD: TIỀN    RIÊNG");
  assert.deepEqual(analyzeNotification(bank, text, [rule]), { error: "RULE_EXCLUDED" });
  assert.ok(analyzeNotification(bank, text, [{ ...rule, enabled: false }]).payment);
}
assert.equal(analyzeNotification(bank, notification, [], { now: new Date(0), activatedAt: new Date(0) }).error, "INVALID_TRANSACTION_TIME");
assert.equal(analyzeNotification(bank, notification, [], { now: new Date(), activatedAt: null }).error, "BEFORE_ACTIVATION");
for (const memo of ["dong quy", "FCF ABC", "FCF A7K9P22", "FCF A7K9P2 FCF AB", "FCF A7K9P2Đ", "dong quy.CT tu 123456789012 FCF A7K9P2"]) {
  const pending = analyze(notification.replace(/GD: .*/, "GD: " + memo)).payment;
  assert.equal(pending?.reference, null);
  assert.equal(pending?.amount, 10000);
}
for (const invalid of [
  notification.replace("+ 10,000", "- 10,000"),
  notification.replace("10,000", "10,00"),
  notification.replace("10,000", "0"),
  notification.replace("30/11", "31/11"),
  notification + "\n" + notification,
]) assert.equal(parseAcbNotification(invalid), null);
for (const [bankCode, bankBin] of rehearsalBanks) {
  assert.equal(notificationReady({ bankCode, bankBin, bankAccountNumber: "001234" }), bankCode === "ACB");
  if (bankCode !== "ACB") assert.equal(bankReader(bankCode, bankBin).parse, null);
}
assert.equal(bankReader("ACB", "970416").parse?.(notification)?.amount, 10000);
assert.equal(bankReader("ACB", "970422").supported, false);
assert.equal(bankReader("OTHER", "970416").supported, false);
assert.equal(notificationReady({ bankCode: "ACB", bankBin: "970416", bankAccountNumber: "xx1234" }), false);
console.log("ACB email/iOS: parser, authentication, bank registry and missing-code checks passed; no database used.");
