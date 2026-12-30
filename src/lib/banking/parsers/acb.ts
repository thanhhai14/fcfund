const creditPattern = /\bACB\s*:\s*TK\s+([0-9]+)\s*\(\s*VND\s*\)\s*\+\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.00)?\s+l[uú]c\s+([01]\d|2[0-3]):([0-5]\d)\s+(\d{2})\/(\d{2})\/(\d{4})(?=\s|[.…]|$)/giu;

export function parseAcbNotification(notification: string) {
  const text = notification.normalize("NFC");
  if ([...text.matchAll(/\bACB\s*:\s*TK\b/giu)].length !== 1) return null;
  const matches = [...text.matchAll(creditPattern)];
  if (matches.length !== 1) return null;

  const [header, account, amountText, hour, minute, day, month, year] = matches[0];
  // Keep absent GD distinct from a complete transfer without a member code.
  const tail = text.slice(matches[0].index + header.length);
  const content = /\bGD\s*:\s*([\s\S]*)/iu.exec(tail)?.[1].trim() ?? "";
  const transferMemo = content.split(/\bCT\s+t[uừ]\s+(?:\d|[X*])/iu, 1)[0];

  const amount = Number(amountText.replaceAll(",", ""));
  const transactionDate = [year, month, day].join("-");
  const date = new Date(transactionDate + "T00:00:00Z");
  if (!Number.isSafeInteger(amount) || amount <= 0
    || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== transactionDate) return null;

  const reconciliationMemo = content.replace(/\d{7,}/g, (digits) => "••••" + digits.slice(-4))
    .replace(/\s+/g, " ").trim().slice(0, 500);
  const incomplete = !transferMemo.trim() || /(?:…|\.{3})$/.test(transferMemo.trim());
  return { account, amount, transactionDate, transactionTime: hour + ":" + minute, transferMemo, content, reconciliationMemo, incomplete };
}
