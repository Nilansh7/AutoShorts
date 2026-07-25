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
const SHEET_RANGE = 'Sheet1!A:G';

// ====== AUTH SETUP ======
const oauth2Client = new google.auth.OAuth2(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET);
oauth2Client.setCredentials({ refresh_token: YOUTUBE_REFRESH_TOKEN });
const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

const serviceAuth = new google.auth.GoogleAuth({
  keyFile: SERVICE_ACCOUNT_KEY_FILE,
  scopes: [
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/spreadsheets',
  ],
});

// ====== HEALTH TOPIC POOL ======
const HEALTH_TOPICS = [
  // Yoga
  'morning yoga routine for beginners',
  'yoga for back pain relief',
  'pranayama breathing techniques',
  'yoga for weight loss',
  'surya namaskar benefits',
  'yoga nidra for deep sleep',
  'yoga for stress and anxiety',
  'yoga poses for flexibility',
  'kapalbhati benefits',
  'yoga for thyroid',
  // Diet & Nutrition
  'intermittent fasting benefits',
  'foods that boost immunity',
  'anti-inflammatory diet tips',
  'gut health and digestion',
  'protein rich Indian foods',
  'foods to avoid for weight loss',
  'best foods for glowing skin',
  'iron rich foods for anaemia',
  'foods that improve memory',
  'diabetes friendly diet tips',
  // Nutrients & Supplements
  'vitamin D deficiency signs',
  'benefits of magnesium',
  'omega 3 fatty acids benefits',
  'vitamin B12 deficiency in Indians',
  'benefits of turmeric and curcumin',
  'zinc benefits for immunity',
  'benefits of ashwagandha',
  'benefits of triphala',
  'collagen foods for skin',
  'calcium and bone health',
  // Lifestyle & Wellness
  'morning habits for better health',
  'why you should sleep by 10pm',
  'how to reduce belly fat naturally',
  'benefits of drinking warm water',
  'benefits of cold showers',
  'digital detox and mental health',
  'how to reduce cortisol levels',
  'benefits of 10 minute walk after meals',
  'how to improve gut microbiome',
  'ayurvedic morning routine',
  // Extra
  'signs of dehydration',
  'foods that damage liver',
  'how sugar affects your body',
  'best time to eat fruits',
  'why you feel tired all the time',
  'foods that reduce inflammation',
  'benefits of fasting in Ayurveda',
  'how to improve sleep quality naturally',
  'causes of vitamin D deficiency in India',
  'best Indian superfoods',
];

// ====== TITLE FORMAT POOL ======
const TITLE_FORMATS = [
  'question',    // "Did You Know Kapalbhati Can Fix Your Thyroid?"
  'bold_claim',  // "Ashwagandha Will Change Your Life in 30 Days"
  'how_to',      // "How to Lose Belly Fat with Just 1 Habit"
  'warning',     // "Stop Eating This — It's Destroying Your Gut"
  'number',      // "5 Signs Your Body Needs More Vitamin D"
  'secret',      // "The Truth About Intermittent Fasting Nobody Tells You"
];

// ====== HELPER: generate metadata with Groq ======
async function generateMetadata(filename, genre) {
  const topic = HEALTH_TOPICS[Math.floor(Math.random() * HEALTH_TOPICS.length)];
  const format = TITLE_FORMATS[Math.floor(Math.random() * TITLE_FORMATS.length)];
  const useHindi = Math.random() > 0.5;

  // Build a concrete title example based on format so model understands exactly what's expected
  const formatExamples = {
    question: `"Can Kapalbhati Really Burn Belly Fat?"`,
    bold_claim: `"Ashwagandha Fixes Stress in Just 2 Weeks"`,
    how_to: `"How to Fix Vitamin D Deficiency in 30 Days"`,
    warning: `"Stop Eating This — It's Destroying Your Gut"`,
    number: `"5 Signs Your Body Needs More Magnesium"`,
    secret: `"The Real Reason You Feel Tired Every Morning"`,
  };
  const example = formatExamples[format] || formatExamples.bold_claim;

  const prompt = `You are a viral YouTube Shorts content writer for Indian health and wellness audiences.

Your task: Write YouTube metadata for a short health video.

Topic: "${topic}"
Title style example (DO NOT copy, just match this energy and structure): ${example}

TITLE RULES — READ CAREFULLY:
- Write a complete, natural English sentence as the title
- 40-70 characters — must be a FULL sentence, never just a word or number
- Do NOT include the style name (e.g. never write "how_to" or "question" in the title)
- Do NOT use markdown (no **bold**, no *italic*, no bullet points)
- Do NOT start with a number alone — always pair it with words (e.g. "5 Signs Your..." not just "5")
- Be specific to the topic — mention the actual thing by name
- NEVER use vague phrases like "Stay Healthy", "Good Health Tips", "Be Fit"

DESCRIPTION RULES:
- Write in English only
- Exactly 3 sentences: (1) surprising fact or hook, (2) key benefit or insight, (3) call to action like "Follow for daily health tips"
- After the 3 sentences, skip one line then add exactly 6-7 hashtags
- Always include: #shorts #health #healthtips
- Add 3-4 specific ones from: #yoga #diet #nutrition #ayurveda #fitness #wellness #weightloss #immunity #indianhealth #guthealth #vitamins #meditation

TAGS RULES:
- 10-12 tags, mix broad and specific, no duplicates
- Include some Hindi transliterated terms where relevant (swasthya, ayurveda, yoga, pranayama)

Respond with ONLY valid JSON. No markdown, no backticks, no explanation before or after:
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
  // Strip markdown code fences if present
  text = text.replace(/^```json/, '').replace(/^```/, '').replace(/```$/, '').trim();
  // Remove bad control characters that break JSON.parse (common with Hindi unicode)
  text = text.replace(/[\u0000-\u001F\u007F]/g, (char) => {
    if (char === '\n' || char === '\r' || char === '\t') return ' ';
    return '';
  });
  try {
    return JSON.parse(text);
  } catch (e) {
    // Last resort: extract JSON object manually
    const match = text.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error('Could not parse Groq response as JSON: ' + text.slice(0, 200));
  }
}

// ====== HELPER: get pending rows from sheet ======
async function getPendingRows(sheets) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: SHEET_RANGE,
  });
  const rows = res.data.values || [];
  const pending = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row[2] === 'pending') {
      pending.push({
        rowNumber: i + 1,
        filename: row[0],
        genre: row[1],
        driveFileId: row[6],
      });
    }
  }
  return pending;
}

// ====== HELPER: update one sheet row ======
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
      console.log('Description preview:', meta.description.slice(0, 80) + '...');
      console.log('Tags:', meta.tags.join(', '));

      // 2. Download from Drive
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
            categoryId: '26', // Howto & Style (better fit for health content)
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

      await updateRow(sheets, item.rowNumber, { status: 'uploaded', youtubeLink: link });
      report.uploaded.push({ filename: item.filename, title: meta.title, link });
    } catch (err) {
      console.error('FAILED:', err.message);
      await updateRow(sheets, item.rowNumber, { status: 'failed', error: err.message });
      report.failed.push({ filename: item.filename, error: err.message });
    }
  }

  // ====== Final report ======
  console.log('\n========== DAILY REPORT ==========');
  console.log(`Uploaded: ${report.uploaded.length}`);
  report.uploaded.forEach((u) => console.log(`  ✅ ${u.filename} | "${u.title}" -> ${u.link}`));
  console.log(`Failed: ${report.failed.length}`);
  report.failed.forEach((f) => console.log(`  ❌ ${f.filename} -> ${f.error}`));
  console.log('===================================\n');

  fs.writeFileSync('last_report.json', JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error('Fatal error:', err);
});