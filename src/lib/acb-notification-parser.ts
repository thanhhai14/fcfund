const creditPattern = /\bACB\s*:\s*TK\s+([0-9]+)\s*\(\s*VND\s*\)\s*\+\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.00)?\s+l[uú]c\s+([01]\d|2[0-3]):([0-5]\d)\s+(\d{2})\/(\d{2})\/(\d{4})(?=\s|[.…]|$)/giu;

export function parseAcbNotification(notification: string) {
  const text = notification.normalize("NFC");
  if ([...text.matchAll(/\bACB\s*:\s*TK\b/giu)].length !== 1) return null;
  const matches = [...text.matchAll(creditPattern)];
  if (matches.length !== 1) return null;

  const [header, account, amountText, hour, minute, day, month, year] = matches[0];
  // A preview can end before GD. The exact credit header is sufficient for manual review.
  const tail = text.slice(matches[0].index + header.length);
  const content = /\bGD\s*:\s*([\s\S]*)/iu.exec(tail)?.[1].trim() ?? "";
  const isPayroll = /^HB\s+LUONG\s+THANG(?![\p{L}\p{N}_])/iu.test(content);
  const transferMemo = content.split(/\bCT\s+t[uừ]\s+(?:\d|[X*])/iu, 1)[0];
  const markers = [...transferMemo.matchAll(/\bFCF\b/gi)];
  const reference = markers.length === 1
    ? /^FCF\s+([A-HJ-NP-Z2-9]{6})(?![\p{L}\p{N}_])/iu.exec(transferMemo.slice(markers[0].index))?.[1].toUpperCase() ?? null
    : null;

  const amount = Number(amountText.replaceAll(",", ""));
  const transactionDate = [year, month, day].join("-");
  const date = new Date(transactionDate + "T00:00:00Z");
  if (!Number.isSafeInteger(amount) || amount <= 0
    || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== transactionDate) return null;

  const reconciliationMemo = content.replace(/\d{7,}/g, (digits) => "••••" + digits.slice(-4))
    .replace(/\s+/g, " ").trim().slice(0, 500);
  return { account, amount, transactionDate, transactionTime: hour + ":" + minute, reference, reconciliationMemo, isPayroll };
}
