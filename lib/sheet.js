// Columns A-G match the original sheet, so old data keeps working.
const HEADERS = ['filename', 'genre', 'status', 'youtube_link', 'date_uploaded', 'error',
  'drive_file_id', 'title', 'description', 'tags', 'privacy', 'md5'];

const range = (tab, a1) => `'${tab.replace(/'/g, "''")}'!${a1}`;
const toRow = (r) => HEADERS.map((h) => r[h] ?? '');

async function hasTab(sheets, spreadsheetId, tab) {
  const meta = await sheets.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
  return meta.data.sheets.some((s) => s.properties.title === tab);
}

async function ensureTab(sheets, spreadsheetId, tab) {
  if (await hasTab(sheets, spreadsheetId, tab)) return;
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests: [{ addSheet: { properties: { title: tab } } }] },
  });
}

async function write(sheets, spreadsheetId, tab, a1, values) {
  await sheets.spreadsheets.values.update({
    spreadsheetId, range: range(tab, a1), valueInputOption: 'RAW', requestBody: { values },
  });
}

async function readRows(sheets, spreadsheetId, tab) {
  const res = await sheets.spreadsheets.values.get({ spreadsheetId, range: range(tab, 'A:L') });
  return (res.data.values || []).slice(1).map((v, i) => ({
    ...Object.fromEntries(HEADERS.map((h, j) => [h, v[j] || ''])),
    rowNumber: i + 2,
  }));
}

const saveRow = (sheets, id, tab, row) =>
  write(sheets, id, tab, `A${row.rowNumber}:L${row.rowNumber}`, [toRow(row)]);

async function appendRows(sheets, spreadsheetId, tab, rows) {
  if (!rows.length) return;
  await sheets.spreadsheets.values.append({
    spreadsheetId, range: range(tab, 'A:L'), valueInputOption: 'RAW',
    requestBody: { values: rows.map(toRow) },
  });
}

module.exports = { HEADERS, ensureTab, hasTab, write, readRows, saveRow, appendRows };
