const test = require('node:test');
const assert = require('node:assert');
const { loadConfig } = require('../lib/config');
const { cleanMetadata, generateMetadata } = require('../lib/metadata');
const { runChannel } = require('../lib/run');

const env = {
  GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'x', GOOGLE_REFRESH_TOKEN: 'x',
  GROQ_API_KEY: 'x', SHEET_ID: 's', DRIVE_FOLDER_ID: 'f',
};
const meta = async () => ({ title: 'T', description: 'D', tags: ['a'] });

function fakes(files, insert) {
  const table = [[]];
  const sheets = { spreadsheets: {
    get: async () => ({ data: { sheets: [{ properties: { title: 'Sheet1' } }] } }),
    values: {
      get: async () => ({ data: { values: table } }),
      update: async ({ range, requestBody }) => { table[Number(range.match(/!A(\d+)/)[1]) - 1] = requestBody.values[0]; },
      append: async ({ requestBody }) => { table.push(...requestBody.values); },
    },
  } };
  const drive = { files: {
    get: async (p) => ({ data: p.alt ? 'stream' : { name: 'yoga' } }),
    list: async () => ({ data: { files } }),
  } };
  const calls = [];
  const youtube = { videos: { insert: async (p) => { calls.push(p); return insert ? insert() : { data: { id: 'vid' } }; } } };
  return { deps: { sheets, drive, youtube, metadata: meta }, table, calls };
}
const go = (f, extra = {}) => {
  const config = { ...loadConfig(env), ...extra };
  return runChannel(config.channels[0], config, f.deps);
};

test('defaults to private, one upload', () => {
  const c = loadConfig(env);
  assert.equal(c.privacy, 'private');
  assert.equal(c.perRun, 1);
  assert.throws(() => loadConfig({}), /Missing settings/);
  assert.throws(() => loadConfig({ ...env, PRIVACY_STATUS: 'Public' }), /PRIVACY_STATUS/);
});

test('uploads once, never twice', async () => {
  const f = fakes([{ id: '1', name: 'a.mp4', md5Checksum: 'h' }, { id: '2', name: 'copy.mp4', md5Checksum: 'h' }]);
  const first = await go(f, { perRun: 5 });
  assert.equal(first.uploaded.length, 1);
  assert.equal(first.counts.duplicate, 1);
  assert.equal(f.calls[0].requestBody.status.privacyStatus, 'private');
  await go(f, { perRun: 5 });
  assert.equal(f.calls.length, 1);
});

test('dry run writes nothing and uploads nothing', async () => {
  const f = fakes([{ id: '1', name: 'a.mp4' }]);
  await go(f, { dryRun: true });
  assert.equal(f.calls.length, 0);
  assert.equal(f.table.length, 1);
});

test('quota error keeps row pending; unknown outcome stays locked', async () => {
  const quota = fakes([{ id: '1', name: 'a.mp4' }], () => { throw new Error('quotaExceeded'); });
  assert.equal((await go(quota)).counts.pending, 1);
  const drop = fakes([{ id: '1', name: 'a.mp4' }], () => { throw new Error('socket hang up'); });
  assert.equal((await go(drop)).counts.uploading, 1);
  await go(drop);
  assert.equal(drop.calls.length, 1);
});

test('long video is skipped', async () => {
  const f = fakes([{ id: '1', name: 'a.mp4', videoMediaMetadata: { durationMillis: '200000' } }]);
  assert.equal((await go(f)).counts.skipped, 1);
  assert.equal(f.calls.length, 0);
});

test('metadata is cleaned and Groq is retried', async () => {
  const m = cleanMetadata({ title: '<b>Hi</b>'.padEnd(150, 'x'), hashtags: ['Yoga'], tags: ['a', 'a'] });
  assert.ok(m.title.length <= 100 && !m.title.includes('<'));
  assert.match(m.description, /#shorts #yoga/);
  assert.deepEqual(m.tags, ['a']);
  let n = 0;
  const fetchFn = async () => (++n === 1
    ? { ok: false, status: 429, json: async () => ({}) }
    : { ok: true, json: async () => ({ choices: [{ message: { content: '{"title":"Ok"}' } }] }) });
  const out = await generateMetadata({ filename: 'a', genre: 'b' }, { language: 'English' },
    { groqKey: 'x', groqModel: 'm' }, { fetchFn, wait: async () => {} });
  assert.equal(out.title, 'Ok');
});
