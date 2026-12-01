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
  let body: unknown = { ...payload, count: 2, data: [exportedRow, {
    ...exportedRow, id: "22345678-1234-4234-8234-123456789abc", direction: "OUT", kind: "EXPENSE",
    amount: 30000, memberName: "Thành viên A", categoryName: "Nước",
  }] };
  const sheetData: unknown[][] = [
    ["ID", "Ngày giao dịch", "Thu/Chi", "Loại giao dịch", "Số tiền (VND)", "Danh mục", "Thành viên", "Nguồn"],
    [row.id, to, "Thu", row.kind, row.amount, "", "", row.source],
  ];
  let writes = 0;
  let releases = 0;
  let fetches = 0;
  let expectedQuery = q;
  const formatCalls: string[] = [];
  const sheetLastRow = () => sheetData.reduce((last, row, index) => row.some((cell) => cell != null && cell !== "") ? index + 1 : last, 0);
  const a1Ranges: Record<string, [number, number, number, number]> = {
    "A1:A2": [1, 1, 2, 1], "B1:B2": [1, 2, 2, 1],
    "A3:G3": [3, 1, 1, 7], "A4:G4": [4, 1, 1, 7], E4: [4, 5, 1, 1],
  };
  const sheet = {
    getLastRow: sheetLastRow,
    getLastColumn: () => Math.max(...sheetData.map((row) => row.length)),
    getMaxRows: () => 1000,
    getMaxColumns: () => 26,
    getRange: (first: string | number, column = 1, height = 1, columns = 1) => {
      const [row, col, count, width] = typeof first === "string" ? a1Ranges[first] : [first, column, height, columns];
      const apply = (fn: (i: number, j: number) => unknown) => {
        for (let i = 0; i < count; i++) for (let j = 0; j < width; j++) {
          (sheetData[row + i - 1] ??= [])[col + j - 1] = fn(i, j);
        }
      };
      const range = {
        getValues: () => Array.from({ length: count }, (_, i) => Array.from({ length: width }, (_, j) =>
          sheetData[row + i - 1]?.[col + j - 1] ?? "")),
        setValues: (values: unknown[][]) => {
          assert.equal(values.length, count);
          assert.ok(values.every((value) => value.length === width));
          writes++;
          apply((i, j) => values[i][j]);
        },
        clearContent: () => apply(() => ""),
        setFontWeight: (weight: string) => { formatCalls.push(`${first} font ${weight}`); return range; },
        setHorizontalAlignment: (alignment: string) => { formatCalls.push(`${first} align ${alignment}`); return range; },
        setNumberFormat: (format: string) => { formatCalls.push(`${row}:${col}:${count}:${width} ${format}`); return range; },
      };
      return range;
    },
  };
  const props: Record<string, string> = { FCFUND_EXPORT_URL: url, FCFUND_EXPORT_KEY: key };
  const vm = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({
      getSheetByName: () => sheet, getSpreadsheetTimeZone: () => "Asia/Ho_Chi_Minh", toast: () => undefined,
    }), flush: () => undefined },
    LockService: { getDocumentLock: () => ({ tryLock: () => true, releaseLock: () => { releases++; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (name: string) => props[name] }) },
    Date,
    Utilities: { formatDate: (value: Date, timezone: string) => {
      assert.equal(timezone, "Asia/Ho_Chi_Minh");
      return value === inputDate ? "2026-11-04" : to;
    } },
    UrlFetchApp: { fetch: (endpoint: string, options: { headers: { Authorization: string }; followRedirects: boolean }) => {
      fetches++;
      assert.equal(endpoint, url + "?" + expectedQuery);
      assert.equal(options.headers.Authorization, "Bearer " + key);
      assert.equal(options.followRedirects, false);
      return { getResponseCode: () => apiStatus, getContentText: () => JSON.stringify(body) };
    } },
  };
  const inputDate = new Date("2026-11-03T17:00:00Z");
  const script = readFileSync("scripts/fcfund-transactions-sheets.gs", "utf8");
  const refresh = runInNewContext(script + "\nrefreshFcfundTransactions", vm) as () => void;
  refresh();
  assert.deepEqual(sheetData.slice(0, 2).map((row) => row.slice(0, 2)), [["Từ ngày", ""], ["Đến ngày", ""]]);
  assert.deepEqual(sheetData[2], ["ID", "Ngày giao dịch", "Thu/Chi", "Thành viên", "Số tiền", "Danh mục", "Nguồn", ""]);
  assert.equal(sheetData[3][0], "Tổng cộng");
  assert.equal(sheetData[3][4], "=SUM(E5:E)");
  assert.equal(sheetData[4][4], 50000);
  assert.equal(sheetData[4][5], "'=1+2");
  assert.deepEqual(sheetData[5].slice(2), ["Chi", "Thành viên A", -30000, "Nước", "ACB_IOS", ""]);
  for (const expected of ["A3:G3 font bold", "A3:G3 align center", "A4:G4 font bold", "1:2:2:1 dd/MM/yyyy",
    '4:5:1:1 #,##0" ₫";-#,##0" ₫";0" ₫"', '5:5:2:1 #,##0" ₫";-#,##0" ₫";0" ₫"']) {
    assert.ok(formatCalls.includes(expected), expected);
  }
  sheetData[0][1] = "01/11/2026";
  sheetData[1][1] = "30/11/2026";
  props.FCFUND_DATE_FROM = "2026-11-10";
  props.FCFUND_DATE_TO = "2026-11-25";
  refresh();
  assert.equal(sheetLastRow(), 6);
  assert.equal(sheetData[0][1], "01/11/2026");
  assert.equal(sheetData[1][1], "30/11/2026");
  apiStatus = 401;
  assert.throws(refresh, /HTTP 401/);
  apiStatus = 200;
  body = { ...payload, count: 2 };
  assert.throws(refresh, /không đúng định dạng/);
  assert.equal(writes, 4);
  sheetData[0][1] = inputDate;
  sheetData[1][1] = "";
  expectedQuery = "from=2026-11-04&to=2026-11-25";
  body = { ...payload, from: "2026-11-04", to: "2026-11-25", count: 0, data: [] };
  refresh();
  assert.equal(sheetData[0][1], inputDate);
  assert.equal(sheetData[1][1], "");
  assert.ok(sheetData[4].every((value) => value === ""));
  assert.equal(sheetLastRow(), 4);
  delete props.FCFUND_DATE_FROM;
  delete props.FCFUND_DATE_TO;
  sheetData[0][1] = "";
  expectedQuery = q;
  body = { ...payload, count: 0, data: [] };
  refresh();
  sheetData[0][1] = "31/11/2026";
  assert.throws(refresh, /B1 không phải ngày hợp lệ/);
  sheetData[0][1] = "22/11/2026";
  sheetData[1][1] = "11/11/2026";
  assert.throws(refresh, /không được lớn hơn/);
  assert.equal(fetches, 6);
  assert.equal(releases, 8);
  console.log("Transactions export: auth, range, field allowlist, limits, and Sheets snapshot checks passed.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
