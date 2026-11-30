const creditPattern = /\bACB\s*:\s*TK\s+([0-9]+)\s*\(\s*VND\s*\)\s*\+\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.00)?\s+l[uú]c\s+([01]\d|2[0-3]):([0-5]\d)\s+(\d{2})\/(\d{2})\/(\d{4})\s*\.[\s\S]*?\bGD\s*:/giu;

export function parseAcbNotification(notification: string) {
  const text = notification.normalize("NFC");
  if ([...text.matchAll(/\bACB\s*:\s*TK\b/giu)].length !== 1) return null;
  const matches = [...text.matchAll(creditPattern)];
  if (matches.length !== 1) return null;

  const [header, account, amountText, hour, minute, day, month, year] = matches[0];
  const content = text.slice(matches[0].index + header.length);
  const references = [...content.matchAll(/\bFCF\s+([A-HJ-NP-Z2-9]{6})\b/gi)];
  if (references.length !== 1) return null;

  const amount = Number(amountText.replaceAll(",", ""));
  const transactionDate = [year, month, day].join("-");
  const date = new Date(transactionDate + "T00:00:00Z");
  if (!Number.isSafeInteger(amount) || amount <= 0
    || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== transactionDate) return null;

  return { account, amount, transactionDate, transactionTime: hour + ":" + minute, reference: references[0][1].toUpperCase() };
}
