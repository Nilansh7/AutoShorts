const fs = require('fs');
const { google } = require('googleapis');

// ====== CONFIG: edit these for each folder you want to import ======
const FOLDER_ID = '1XbRxSbtNtjlq-gPOb3XMM53HfIb1kJMZ'; // the Drive folder to scan
const SHEET_ID = '1kTw3jH_mfcPAwo4kXke8kD3Awp742hirvowcsoxE_Ds';            // your tracking sheet ID
const SERVICE_ACCOUNT_KEY_FILE = './service_account.json'; // path to your service account JSON
// =====================================================================

async function main() {
  // Auth with service account, scoped for both Drive (read) and Sheets (write)
  const auth = new google.auth.GoogleAuth({
    keyFile: SERVICE_ACCOUNT_KEY_FILE,
    scopes: [
      'https://www.googleapis.com/auth/drive.readonly',
      'https://www.googleapis.com/auth/spreadsheets',
    ],
  });

  const authClient = await auth.getClient();
  const drive = google.drive({ version: 'v3', auth: authClient });
  const sheets = google.sheets({ version: 'v4', auth: authClient });

  // 1. Get the folder's own name (used as "genre")
  const folderMeta = await drive.files.get({
    fileId: FOLDER_ID,
    fields: 'name',
  });
  const genre = folderMeta.data.name;
  console.log(`Genre detected from folder name: "${genre}"`);

  // 2. List all video files inside that folder
  let allFiles = [];
  let pageToken = null;
  do {
    const res = await drive.files.list({
      q: `'${FOLDER_ID}' in parents and mimeType contains 'video/' and trashed = false`,
      fields: 'nextPageToken, files(id, name)',
      pageToken,
      pageSize: 1000,
    });
    allFiles = allFiles.concat(res.data.files);
    pageToken = res.data.nextPageToken;
  } while (pageToken);

  console.log(`Found ${allFiles.length} video files in this folder.`);

  if (allFiles.length === 0) {
    console.log('No files found — double check the FOLDER_ID and that the service account has access.');
    return;
  }

  // 3. Read existing sheet rows to avoid duplicate entries
  const existing = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: 'Sheet1!A:A', // filenames column
  });
  const existingFilenames = new Set((existing.data.values || []).flat());

  // 4. Build new rows for files not already tracked
  const newRows = allFiles
    .filter((f) => !existingFilenames.has(f.name))
    .map((f) => [f.name, genre, 'pending', '', '', '', f.id]); 
    // columns: filename | genre | status | youtube_link | date_uploaded | error | drive_file_id

  if (newRows.length === 0) {
    console.log('All files from this folder are already in the sheet. Nothing to add.');
    return;
  }

  // 5. Append new rows to the sheet
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: 'Sheet1!A:G',
    valueInputOption: 'RAW',
    requestBody: { values: newRows },
  });

  console.log(`Added ${newRows.length} new rows to the sheet.`);
}

main().catch((err) => {
  console.error('Error:', err.message);
});
