const PRIVACY = ['private', 'unlisted', 'public'];

const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);

function loadConfig(rawEnv = process.env) {
  // Secrets pasted into GitHub often carry a trailing space or newline; that alone breaks Google login.
  const env = Object.fromEntries(
    Object.entries(rawEnv).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));

  const privacy = env.PRIVACY_STATUS || 'private';
  if (!PRIVACY.includes(privacy)) throw new Error(`PRIVACY_STATUS must be one of ${PRIVACY.join(', ')}`);

  const perRun = Number(env.UPLOADS_PER_RUN || 1);
  if (!Number.isInteger(perRun) || perRun < 1 || perRun > 20) {
    throw new Error('UPLOADS_PER_RUN must be a whole number from 1 to 20');
  }

  let raw;
  if (env.CHANNELS_JSON) {
    try {
      raw = JSON.parse(env.CHANNELS_JSON);
    } catch {
      throw new Error('CHANNELS_JSON is not valid JSON'); // never echo it: it holds tokens
    }
    if (!Array.isArray(raw) || !raw.length) throw new Error('CHANNELS_JSON must be a non-empty array');
  } else {
    raw = [{ name: 'main' }];
  }

  let channels = raw.map((c) => ({
    name: c.name,
    folderIds: list(c.folderId || env.DRIVE_FOLDER_ID),
    sheetId: c.sheetId || env.SHEET_ID,
    sheetTab: c.sheetTab || env.SHEET_TAB || 'Sheet1',
    refreshToken: String(c.refreshToken || '').trim() || env.YOUTUBE_REFRESH_TOKEN || env.GOOGLE_REFRESH_TOKEN,
    niche: c.niche || env.CONTENT_NICHE || '',
    language: c.language || env.CONTENT_LANGUAGE || 'English',
    categoryId: c.categoryId || env.CATEGORY_ID || '26',
  }));

  const missing = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN', 'GROQ_API_KEY']
    .filter((k) => !env[k]);
  for (const c of channels) {
    if (!c.name) missing.push('channel name');
    if (!c.folderIds.length) missing.push(`DRIVE_FOLDER_ID (${c.name})`);
    if (!c.sheetId) missing.push(`SHEET_ID (${c.name})`);
  }
  if (missing.length) throw new Error(`Missing settings: ${missing.join(', ')}`);

  const tabs = channels.map((c) => `${c.sheetId}/${c.sheetTab}`);
  if (new Set(tabs).size !== tabs.length) throw new Error('Every channel needs its own sheetTab');

  if (env.CHANNEL) {
    channels = channels.filter((c) => c.name === env.CHANNEL);
    if (!channels.length) throw new Error(`No channel named "${env.CHANNEL}"`);
  }

  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    driveToken: env.GOOGLE_REFRESH_TOKEN,
    groqKey: env.GROQ_API_KEY,
    groqModel: env.GROQ_MODEL || 'openai/gpt-oss-120b',
    topicMode: env.TOPIC_MODE || 'file',
    privacy,
    perRun,
    dryRun: env.DRY_RUN === 'true',
    allowLandscape: env.ALLOW_LANDSCAPE === 'true',
    channels,
  };
}

module.exports = { loadConfig };
