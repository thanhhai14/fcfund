const FCFUND_TAB = 'FCFund_Data';
const FCFUND_HEADERS = ['ID', 'Ngày giao dịch', 'Thu/Chi', 'Loại giao dịch', 'Số tiền (VND)', 'Danh mục', 'Thành viên', 'Nguồn'];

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

    const configuredFrom = (config.getProperty('FCFUND_DATE_FROM') || '').trim();
    const configuredTo = (config.getProperty('FCFUND_DATE_TO') || '').trim();
    if (Boolean(configuredFrom) !== Boolean(configuredTo)) throw new Error('Hãy nhập cả hai ngày hoặc để trống cả hai.');
    const today = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
    const from = configuredFrom || today.slice(0, 7) + '-01';
    const to = configuredTo || today;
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
    const sheet = spreadsheet.getSheetByName(FCFUND_TAB) || spreadsheet.insertSheet(FCFUND_TAB);
    const previousRows = sheet.getLastRow();
    const width = FCFUND_HEADERS.length;
    if (previousRows && sheet.getRange(1, 1, 1, width).getValues()[0].some((cell, index) => cell !== FCFUND_HEADERS[index])) {
      throw new Error('Tab FCFund_Data đã có dữ liệu khác. Hãy đổi tên tab đó trước khi đồng bộ.');
    }
    // Overwrite the old snapshot and blank its surplus rows in one write.
    while (values.length < previousRows) values.push(Array(width).fill(''));
    if (sheet.getMaxRows() < values.length) sheet.insertRowsAfter(sheet.getMaxRows(), values.length - sheet.getMaxRows());
    sheet.getRange(1, 1, values.length, width).setValues(values);
    SpreadsheetApp.flush();
    spreadsheet.toast('Đã cập nhật ' + payload.count + ' giao dịch (' + from + ' → ' + to + ').', 'FCFund');
  } finally {
    lock.releaseLock();
  }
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
    return [row.id, row.transactionDate, row.direction === 'IN' ? 'Thu' : 'Chi', fcfundSheetText_(row.kind), row.amount,
      fcfundSheetText_(row.categoryName), fcfundSheetText_(row.memberName), fcfundSheetText_(row.source)];
  })];
}

function fcfundSheetText_(value) {
  const text = value || '';
  // Data from FCFund should be displayed as text, never evaluated as a formula.
  return /^\s*[=+@-]/.test(text) ? "'" + text : text;
}
