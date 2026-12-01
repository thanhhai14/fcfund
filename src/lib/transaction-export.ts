import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { APP_TIMEZONE } from "./constants";

export const TRANSACTION_EXPORT_LIMIT = 5000;
const MAX_RANGE_DAYS = 366;
const DAY_MS = 86_400_000;
const date = z.iso.date().refine((value) => !value.startsWith("0000-"));

type ExportRow = {
  id: string;
  transactionDate: string;
  direction: "IN" | "OUT";
  kind: string;
  amount: number;
  categoryName: string | null;
  memberName: string | null;
  source: string;
};

type Options = {
  key?: string;
  clubId?: string;
  read: (filters: { clubId: string; from: string; to: string; limit: number }) => Promise<ExportRow[]>;
};

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function getTransactionExport(request: Request, { key, clubId, read }: Options) {
  const configuredClub = z.uuid().safeParse(clubId);
  const authorization = request.headers.get("Authorization");
  if (!key || !/^[a-f0-9]{64}$/i.test(key) || !configuredClub.success || !authorization
    || !timingSafeEqual(digest(authorization), digest("Bearer " + key))) {
    return json({ error: "UNAUTHORIZED" }, 401);
  }

  const query = new URL(request.url).searchParams;
  const range = z.object({ from: date, to: date }).safeParse({ from: query.get("from"), to: query.get("to") });
  if (!range.success || query.getAll("from").length !== 1 || query.getAll("to").length !== 1) {
    return json({ error: "INVALID_DATE_RANGE", message: "from and to must be dates in YYYY-MM-DD format." }, 400);
  }
  const { from, to } = range.data;
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
  if (days < 1 || days > MAX_RANGE_DAYS) {
    return json({ error: "INVALID_DATE_RANGE", message: "Choose a range of 1 to 366 days." }, 400);
  }

  try {
    const data = await read({ clubId: configuredClub.data, from, to, limit: TRANSACTION_EXPORT_LIMIT + 1 });
    if (data.length > TRANSACTION_EXPORT_LIMIT) {
      return json({ error: "EXPORT_LIMIT_EXCEEDED", message: "Choose a shorter date range." }, 422);
    }
    // Explicitly project public export fields; never serialize additional database columns.
    const rows = data.map(({ id, transactionDate, direction, kind, amount, categoryName, memberName, source }) =>
      ({ id, transactionDate, direction, kind, amount, categoryName, memberName, source }));
    return json({ from, to, timezone: APP_TIMEZONE, currency: "VND", count: rows.length, data: rows });
  } catch {
    return json({ error: "EXPORT_UNAVAILABLE" }, 503);
  }
}
