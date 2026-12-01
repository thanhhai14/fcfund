import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { getTransactionExport } from "../src/lib/transaction-export";

const key = "a".repeat(64);
const clubId = "12345678-1234-4234-8234-123456789abc";
const from = "2026-11-01";
const to = "2026-11-30";
const url = "https://example.test/api/v1/transactions";
const request = (query: string, token?: string) => new Request(url + "?" + query, {
  headers: token ? { Authorization: "Bearer " + token } : {},
});
const row = {
  id: clubId, transactionDate: to, direction: "IN" as const, kind: "MEMBER_PAYMENT",
  amount: 50000, categoryName: "=1+2", memberName: null, source: "ACB_IOS", note: "private",
};

async function main() {
  let reads = 0;
  const opts = { key, clubId, read: async (filters: unknown) => {
    reads++;
    assert.deepEqual(filters, { clubId, from, to, limit: 5001 });
    return [row];
  } };
  const q = `from=${from}&to=${to}`;
  assert.equal((await getTransactionExport(request(q), opts)).status, 401);
  assert.equal((await getTransactionExport(request(q, "b".repeat(64)), opts)).status, 401);
  assert.equal((await getTransactionExport(request(q, key), { ...opts, clubId: "bad" })).status, 401);
  for (const invalid of [
    "from=2026-11-01", "from=2026-02-30&to=2026-03-01", "from=2026-11-30&to=2026-11-01",
    "from=2025-01-01&to=2026-12-31", q + "&from=2026-11-02",
  ]) assert.equal((await getTransactionExport(request(invalid, key), opts)).status, 400);
  assert.equal(reads, 0);
  const response = await getTransactionExport(request(q + "&clubId=ignored", key), opts);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  const payload = await response.json();
  const { note, ...exportedRow } = row;
  assert.equal(note, "private");
  assert.deepEqual(payload, { from, to, timezone: "Asia/Ho_Chi_Minh", currency: "VND", count: 1, data: [exportedRow] });
  for (const [read, status] of [
    [async () => Array(5001).fill(row), 422],
    [async () => { throw new Error("private database error"); }, 503],
  ] as const) assert.equal((await getTransactionExport(request(q, key), { ...opts, read })).status, status);

  let apiStatus = 200;
  let body: unknown = payload;
  let lastRow = 0;
  let sheetData: unknown[][] = [];
  let writes = 0;
  let releases = 0;
  const sheet = {
    getLastRow: () => lastRow,
    getMaxRows: () => 1000,
    getRange: () => ({
      getValues: () => [sheetData[0]],
      setValues: (values: unknown[][]) => { writes++; sheetData = values; lastRow = values.length; },
    }),
  };
  const props: Record<string, string> = { FCFUND_EXPORT_URL: url, FCFUND_EXPORT_KEY: key };
  const vm = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({
      getSheetByName: () => sheet, toast: () => undefined,
    }), flush: () => undefined },
    LockService: { getDocumentLock: () => ({ tryLock: () => true, releaseLock: () => { releases++; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (name: string) => props[name] }) },
    Utilities: { formatDate: () => to },
    UrlFetchApp: { fetch: (endpoint: string, options: { headers: { Authorization: string }; followRedirects: boolean }) => {
      assert.equal(endpoint, url + "?" + q);
      assert.equal(options.headers.Authorization, "Bearer " + key);
      assert.equal(options.followRedirects, false);
      return { getResponseCode: () => apiStatus, getContentText: () => JSON.stringify(body) };
    } },
  };
  const script = readFileSync("scripts/fcfund-transactions-sheets.gs", "utf8");
  const refresh = runInNewContext(script + "\nrefreshFcfundTransactions", vm) as () => void;
  refresh();
  assert.equal(sheetData[1][4], 50000);
  assert.equal(sheetData[1][5], "'=1+2");
  refresh();
  assert.equal(lastRow, 2);
  apiStatus = 401;
  assert.throws(refresh, /HTTP 401/);
  apiStatus = 200;
  body = { ...payload, count: 2 };
  assert.throws(refresh, /không đúng định dạng/);
  assert.equal(writes, 2);
  body = { ...payload, count: 0, data: [] };
  refresh();
  assert.ok(sheetData[1].every((value) => value === ""));
  assert.equal(releases, 5);
  console.log("Transactions export: auth, range, field allowlist, limits, and Sheets snapshot checks passed.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
