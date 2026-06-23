require('dotenv').config();
const fs = require('fs');
const { google } = require('googleapis');

// ====== CONFIG (from .env) ======
const {
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  YOUTUBE_REFRESH_TOKEN,
  GROQ_API_KEY,
  SHEET_ID,
  SERVICE_ACCOUNT_KEY_FILE,
  UPLOADS_PER_RUN,
} = process.env;

const NUM_TO_UPLOAD = parseInt(UPLOADS_PER_RUN || '5', 10);
const SHEET_RANGE = 'Sheet1!A:G'; // filename | genre | status | youtube_link | date_uploaded | error | drive_file_id

// ====== AUTH SETUP ======

// OAuth client acting as YOUR channel (for YouTube upload)
const oauth2Client = new google.auth.OAuth2(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET);
oauth2Client.setCredentials({ refresh_token: YOUTUBE_REFRESH_TOKEN });
const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

// Service account for Drive (read) + Sheets (write)
const serviceAuth = new google.auth.GoogleAuth({
  keyFile: SERVICE_ACCOUNT_KEY_FILE,
  scopes: [
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/spreadsheets',
  ],
});

// ====== HELPER: ask Groq (Llama 3.3 70B) for title/description/tags ======
async function generateMetadata(filename, genre) {
  const seed = Math.floor(Math.random() * 100000); // forces variety across calls
  const prompt = `You are a viral YouTube Shorts copywriter. Write metadata for ONE short.

Genre/theme: "${genre}"
Random seed (use this to vary your wording, don't mention it): ${seed}

STRICT RULES:
- Write ONLY in English. Even if the genre name mentions another language (e.g. "Hindi"), that describes the video's audio/content language, not the metadata language — title, description, and tags must always be in English.
- Title: 40-70 characters, punchy and specific, NOT generic. Avoid bland phrases like "Motivate Yourself" or "Motivate Now" — instead use a hook, a question, a bold claim, or an emotional angle. Vary sentence structure each time.
- Do not reuse the same 2-3 word template every time. Be creative: use power words, curiosity gaps, or a short relatable phrase.
- Description: 2-3 sentences, engaging, end with 3-5 relevant hashtags including #shorts.
- Tags: 8-10 relevant, specific search tags (not just "motivation" repeated).

Examples of GOOD varied titles for a motivational genre (do not copy these, just match this level of variety and punch):
"This 10-Second Mindset Shift Changes Everything"
"Why Most People Quit Right Before Winning"
"The One Sentence That Will Wreck Your Excuses"

Respond with ONLY valid JSON, no markdown, no backticks, in exactly this format:
{"title": "...", "description": "...", "tags": ["tag1", "tag2", "..."]}`;

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: prompt }],
      temperature: 1.0,
    }),
  });

  const data = await res.json();

  if (!data.choices || !data.choices[0]) {
    throw new Error('Groq did not return a valid response: ' + JSON.stringify(data));
  }

  let text = data.choices[0].message.content.trim();
  text = text.replace(/^```json/, '').replace(/^```/, '').replace(/```$/, '').trim();

  return JSON.parse(text);
}

// ====== HELPER: read sheet, return pending rows with their real row numbers ======
async function getPendingRows(sheets) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: SHEET_RANGE,
  });
  const rows = res.data.values || [];
  // rows[0] is header. Data starts at index 1 => actual sheet row number = index + 1
  const pending = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const status = row[2];
    if (status === 'pending') {
      pending.push({
        rowNumber: i + 1, // 1-indexed sheet row
        filename: row[0],
        genre: row[1],
        driveFileId: row[6],
      });
    }
  }
  return pending;
}

// ====== HELPER: update one row's status in the sheet ======
async function updateRow(sheets, rowNumber, { status, youtubeLink, error }) {
  const date = new Date().toISOString().split('T')[0];
  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `Sheet1!C${rowNumber}:F${rowNumber}`,
    valueInputOption: 'RAW',
    requestBody: {
      values: [[status, youtubeLink || '', date, error || '']],
    },
  });
}

// ====== MAIN ======
async function main() {
  const authClient = await serviceAuth.getClient();
  const drive = google.drive({ version: 'v3', auth: authClient });
  const sheets = google.sheets({ version: 'v4', auth: authClient });

  console.log('Reading sheet for pending uploads...');
  const pendingRows = await getPendingRows(sheets);
  console.log(`Found ${pendingRows.length} pending shorts. Will process up to ${NUM_TO_UPLOAD}.`);

  const batch = pendingRows.slice(0, NUM_TO_UPLOAD);
  const report = { uploaded: [], failed: [] };

  for (const item of batch) {
    console.log(`\n--- Processing: ${item.filename} ---`);
    try {
      // 1. Generate metadata
      console.log('Generating title/description/tags with Groq...');
      const meta = await generateMetadata(item.filename, item.genre);
      console.log('Title:', meta.title);

      // 2. Download the file stream from Drive
      console.log('Downloading from Drive...');
      const driveRes = await drive.files.get(
        { fileId: item.driveFileId, alt: 'media' },
        { responseType: 'stream' }
      );

      // 3. Upload to YouTube
      console.log('Uploading to YouTube...');
      const uploadRes = await youtube.videos.insert({
        part: 'snippet,status',
        requestBody: {
          snippet: {
            title: meta.title,
            description: meta.description,
            tags: meta.tags,
            categoryId: '24', // Entertainment
          },
          status: {
            privacyStatus: 'public',
            selfDeclaredMadeForKids: false,
          },
        },
        media: { body: driveRes.data },
      });

      const videoId = uploadRes.data.id;
      const link = `https://youtube.com/shorts/${videoId}`;
      console.log('Uploaded successfully:', link);

      // 4. Update sheet
      await updateRow(sheets, item.rowNumber, { status: 'uploaded', youtubeLink: link });
      report.uploaded.push({ filename: item.filename, link });
    } catch (err) {
      console.error('FAILED:', err.message);
      await updateRow(sheets, item.rowNumber, { status: 'failed', error: err.message });
      report.failed.push({ filename: item.filename, error: err.message });
    }
  }

  // ====== Final report ======
  console.log('\n========== DAILY REPORT ==========');
  console.log(`Uploaded: ${report.uploaded.length}`);
  report.uploaded.forEach((u) => console.log(`  ✅ ${u.filename} -> ${u.link}`));
  console.log(`Failed: ${report.failed.length}`);
  report.failed.forEach((f) => console.log(`  ❌ ${f.filename} -> ${f.error}`));
  console.log('===================================\n');

  // Save report to a local file too (useful for GitHub Actions logs later)
  fs.writeFileSync('last_report.json', JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error('Fatal error:', err);
});
