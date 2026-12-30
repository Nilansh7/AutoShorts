const { ensureTab, write, readRows, saveRow, appendRows, HEADERS } = require('./sheet');
const { listVideos } = require('./drive');
const { generateMetadata } = require('./metadata');

const MAX_SHORT_MS = 180000;
const today = () => new Date().toISOString().slice(0, 10);

// Errors where YouTube certainly did not accept the video and later videos would fail too.
const BLOCKING = /quotaExceeded|uploadLimitExceeded|exceeded.*quota|exceeded the number of videos|invalid_grant|youtubeSignupRequired/i;
const errorText = (e) => [e.message, ...(e.errors || []).map((x) => x.reason)].join(' | ').slice(0, 500);

async function syncFolder(channel, videos, rows, sheets, dryRun) {
  const ids = new Set(rows.map((r) => r.drive_file_id));
  const hashes = new Set(rows.map((r) => r.md5).filter(Boolean));
  const fresh = [];
  for (const v of videos) {
    if (ids.has(v.id)) continue;
    ids.add(v.id);
    const row = { filename: v.name, genre: v.genre, status: 'pending', drive_file_id: v.id, md5: v.md5Checksum || '' };
    if (row.md5 && hashes.has(row.md5)) Object.assign(row, { status: 'duplicate', error: 'Same file content already listed' });
    hashes.add(row.md5);
    fresh.push(row);
  }
  if (!dryRun) await appendRows(sheets, channel.sheetId, channel.sheetTab, fresh);
  return fresh;
}

async function runChannel(channel, config, { drive, sheets, youtube, metadata = generateMetadata }) {
  const result = { channel: channel.name, added: 0, uploaded: [], failed: [], skipped: [], counts: {} };
  const { sheetId, sheetTab } = channel;

  if (!config.dryRun) {
    await ensureTab(sheets, sheetId, sheetTab);
    await write(sheets, sheetId, sheetTab, 'A1:L1', [HEADERS]);
  }
  const videos = [];
  for (const id of channel.folderIds) videos.push(...await listVideos(drive, id));
  const byId = new Map(videos.map((v) => [v.id, v]));

  let rows = await readRows(sheets, sheetId, sheetTab);
  const fresh = await syncFolder(channel, videos, rows, sheets, config.dryRun);
  result.added = fresh.length;
  rows = config.dryRun ? [...rows, ...fresh] : await readRows(sheets, sheetId, sheetTab);

  // A file that already has an upload (or an unknown outcome) is never sent again.
  const done = rows.filter((r) => ['uploaded', 'uploading'].includes(r.status) || r.youtube_link);
  const doneIds = new Set(done.map((r) => r.drive_file_id));
  let attempts = 0;

  for (const row of rows) {
    if (attempts >= config.perRun) break;
    if (row.status !== 'pending' || row.youtube_link || doneIds.has(row.drive_file_id)) continue;
    const save = () => (config.dryRun ? null : saveRow(sheets, sheetId, sheetTab, row));
    let sent = false;
    try {
      const file = byId.get(row.drive_file_id);
      if (!file) throw new Error('File is not in the configured Drive folder');
      if (Number(file.videoMediaMetadata?.durationMillis || 0) > MAX_SHORT_MS) {
        Object.assign(row, { status: 'skipped', error: 'Longer than 3 minutes, not a Short' });
        await save();
        result.skipped.push(row.filename);
        continue;
      }
      attempts++;
      const meta = await metadata(
        { filename: row.filename, genre: row.genre, notes: file.description }, channel, config);
      if (config.dryRun) {
        result.skipped.push(`${row.filename} (dry run): ${meta.title}`);
        continue;
      }
      Object.assign(row, {
        status: 'uploading', title: meta.title, description: meta.description,
        tags: meta.tags.join(', '), privacy: config.privacy, error: '',
      });
      await save();
      const media = await drive.files.get(
        { fileId: row.drive_file_id, alt: 'media', supportsAllDrives: true }, { responseType: 'stream' });
      sent = true;
      const res = await youtube.videos.insert({
        part: ['snippet', 'status'],
        notifySubscribers: config.privacy === 'public',
        requestBody: {
          snippet: { ...meta, categoryId: channel.categoryId },
          status: { privacyStatus: config.privacy, selfDeclaredMadeForKids: false },
        },
        media: { body: media.data },
      });
      doneIds.add(row.drive_file_id);
      Object.assign(row, {
        status: 'uploaded', date_uploaded: today(),
        youtube_link: `https://youtube.com/shorts/${res.data.id}`,
        privacy: res.data.status?.privacyStatus || config.privacy,
      });
      result.uploaded.push({ filename: row.filename, title: meta.title, link: row.youtube_link, privacy: row.privacy });
      await save();
    } catch (err) {
      const error = errorText(err);
      result.failed.push({ filename: row.filename, error });
      const blocked = BLOCKING.test(error) || err.fatal;
      // A network drop or 5xx after sending may still have created the video: leave it locked.
      const unknown = sent && !blocked && !(err.code >= 400 && err.code < 500);
      if (row.status !== 'uploaded') {
        row.status = blocked ? 'pending' : unknown ? 'uploading' : 'failed';
        row.error = unknown ? `CHECK YouTube Studio before retrying: ${error}` : error;
      }
      await save();
      if (blocked) break;
    }
  }

  for (const r of rows) result.counts[r.status] = (result.counts[r.status] || 0) + 1;
  return result;
}

module.exports = { runChannel };
