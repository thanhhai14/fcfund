const FCFUND_TAB = 'FCFund_Data';
const FCFUND_HEADERS = ['ID', 'Ngày giao dịch', 'Thu/Chi', 'Thành viên', 'Số tiền', 'Danh mục', 'Nguồn'];
const FCFUND_LEGACY_HEADERS = ['ID', 'Ngày giao dịch', 'Thu/Chi', 'Loại giao dịch', 'Số tiền (VND)', 'Danh mục', 'Thành viên', 'Nguồn'];
const FCFUND_AMOUNT_FORMAT = '#,##0" ₫";-#,##0" ₫";0" ₫"';
const FCFUND_DATE_FORMAT = 'dd/MM/yyyy';
const FCFUND_HEADER_ROW = 3;

function onOpen() {
  SpreadsheetApp.getUi().createMenu('FCFund')
    .addItem('Cập nhật Thu & chi', 'refreshFcfundTransactions')
    .addToUi();
}

function refreshFcfundTransactions() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const lock = LockService.getDocumentLock();
  if (!lock || !lock.tryLock(1000)) throw new Error('Đang có một lượt đồng bộ FCFund khác.');
  try {
    const config = PropertiesService.getScriptProperties();
    const endpoint = (config.getProperty('FCFUND_EXPORT_URL') || '').trim();
    const key = (config.getProperty('FCFUND_EXPORT_KEY') || '').trim();
    if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?\/api\/v1\/transactions$/i.test(endpoint) || !/^[a-f0-9]{64}$/i.test(key)) {
      throw new Error('Kiểm tra FCFUND_EXPORT_URL (HTTPS, đúng endpoint) và FCFUND_EXPORT_KEY (64 ký tự hex).');
    }

    const existingSheet = spreadsheet.getSheetByName(FCFUND_TAB);
    const layout = fcfundSheetLayout_(existingSheet);
    const [[fromCell], [toCell]] = existingSheet && !layout.legacy
      ? existingSheet.getRange('B1:B2').getValues() : [[''], ['']];
    const timezone = spreadsheet.getSpreadsheetTimeZone();
    const today = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
    const from = fcfundResolveDate_(fromCell, config, 'FCFUND_DATE_FROM', today.slice(0, 7) + '-01', 'B1', timezone);
    const to = fcfundResolveDate_(toCell, config, 'FCFUND_DATE_TO', today, 'B2', timezone);
    if (from > to) throw new Error('Từ ngày không được lớn hơn Đến ngày.');
    const response = UrlFetchApp.fetch(endpoint + '?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to), {
      headers: { Authorization: 'Bearer ' + key },
      followRedirects: false,
      muteHttpExceptions: true,
    });
    const status = response.getResponseCode();
    if (status !== 200) throw new Error('FCFund trả HTTP ' + status + '. Dữ liệu cũ không bị thay đổi.');
    let payload;
    try {
      payload = JSON.parse(response.getContentText());
    } catch {
      throw new Error('FCFund không trả JSON hợp lệ. Dữ liệu cũ không bị thay đổi.');
    }
    const values = fcfundExportRows_(payload, from, to);

    // Validate the full response before touching the spreadsheet.
    const sheet = existingSheet || spreadsheet.insertSheet(FCFUND_TAB);
    const width = layout.width;
    const totalRow = ['Tổng cộng', '', '', '', '=SUM(E5:E)', '', ''];
    values.splice(1, 0, totalRow);
    if (width > FCFUND_HEADERS.length) values.forEach((row) => row.push(''));
    while (values.length < sheet.getLastRow() - FCFUND_HEADER_ROW + 1) values.push(Array(width).fill(''));
    const requiredRows = Math.max(5, FCFUND_HEADER_ROW - 1 + values.length);
    if (sheet.getMaxRows() < requiredRows) sheet.insertRowsAfter(sheet.getMaxRows(), requiredRows - sheet.getMaxRows());
    sheet.getRange(FCFUND_HEADER_ROW, 1, values.length, width).setValues(values);
    // Only legacy tabs use rows 1–2 for the old snapshot, rather than date inputs.
    if (layout.legacy) sheet.getRange(1, 1, 2, width).clearContent();
    sheet.getRange('A1:A2').setValues([['Từ ngày'], ['Đến ngày']]);
    sheet.getRange('B1:B2').setNumberFormat(FCFUND_DATE_FORMAT);
    sheet.getRange('A3:G3').setFontWeight('bold').setHorizontalAlignment('center');
    sheet.getRange('A4:G4').setFontWeight('bold');
    sheet.getRange('E4').setNumberFormat(FCFUND_AMOUNT_FORMAT);
    if (payload.count) sheet.getRange(5, 5, payload.count, 1).setNumberFormat(FCFUND_AMOUNT_FORMAT);
    SpreadsheetApp.flush();
    spreadsheet.toast('Đã cập nhật ' + payload.count + ' giao dịch (' + from + ' → ' + to + ').', 'FCFund');
  } finally {
    lock.releaseLock();
  }
}

function fcfundSheetLayout_(sheet) {
  const width = FCFUND_HEADERS.length;
  if (!sheet || !sheet.getLastRow() || (sheet.getLastRow() <= 2 && sheet.getLastColumn() <= 2)) {
    return { legacy: false, width };
  }
  const firstRows = sheet.getRange(1, 1, Math.min(3, sheet.getMaxRows()),
    Math.min(FCFUND_LEGACY_HEADERS.length, sheet.getMaxColumns())).getValues();
  const matches = (row, labels) => row && labels.every((label, index) => row[index] === label);
  if (matches(firstRows[2], FCFUND_HEADERS)) return { legacy: false, width };
  if (matches(firstRows[0], FCFUND_LEGACY_HEADERS)) return { legacy: true, width: FCFUND_LEGACY_HEADERS.length };
  if (matches(firstRows[0], FCFUND_HEADERS)) return { legacy: true, width };
  throw new Error('Tab FCFund_Data đã có dữ liệu khác. Hãy đổi tên tab đó trước khi đồng bộ.');
}

function fcfundResolveDate_(cell, config, property, fallback, position, timezone) {
  const blank = (value) => value == null || (typeof value === 'string' && !value.trim());
  if (!blank(cell)) return fcfundIsoDate_(cell, position, timezone);
  const configured = config.getProperty(property);
  return blank(configured) ? fallback : fcfundIsoDate_(configured, property, timezone);
}

function fcfundIsoDate_(value, label, timezone) {
  const text = value instanceof Date && Number.isFinite(value.getTime())
    ? Utilities.formatDate(value, timezone, 'yyyy-MM-dd')
    : typeof value === 'string' ? value.trim() : '';
  const displayDate = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  const iso = displayDate ? [displayDate[3], displayDate[2], displayDate[1]].join('-') : text;
  const parsed = new Date(iso + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith('0000-')
    || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) {
    throw new Error(label + ' không phải ngày hợp lệ. Dùng định dạng dd/MM/yyyy.');
  }
  return iso;
}

function fcfundExportRows_(payload, from, to) {
  if (!payload || payload.from !== from || payload.to !== to || payload.currency !== 'VND'
    || !Array.isArray(payload.data) || payload.count !== payload.data.length || payload.count > 5000) {
    throw new Error('Phản hồi FCFund không đúng định dạng hoặc khoảng ngày.');
  }
  const ids = new Set();
  return [FCFUND_HEADERS.slice(), ...payload.data.map((row) => {
    if (!row || typeof row.id !== 'string' || !/^[\da-f-]{36}$/i.test(row.id) || ids.has(row.id)
      || typeof row.transactionDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.transactionDate)
      || row.transactionDate < from || row.transactionDate > to
      || !['IN', 'OUT'].includes(row.direction) || !Number.isSafeInteger(row.amount) || row.amount <= 0
      || typeof row.kind !== 'string' || typeof row.source !== 'string'
      || (row.categoryName !== null && typeof row.categoryName !== 'string')
      || (row.memberName !== null && typeof row.memberName !== 'string')) {
      throw new Error('FCFund trả dòng giao dịch không hợp lệ. Dữ liệu cũ không bị thay đổi.');
    }
    ids.add(row.id);
    return [row.id, row.transactionDate, row.direction === 'IN' ? 'Thu' : 'Chi', fcfundSheetText_(row.memberName),
      row.direction === 'OUT' ? -row.amount : row.amount, fcfundSheetText_(row.categoryName), fcfundSheetText_(row.source)];
  })];
}

function fcfundSheetText_(value) {
  const text = value || '';
  // Data from FCFund should be displayed as text, never evaluated as a formula.
  return /^\s*[=+@-]/.test(text) ? "'" + text : text;
}
