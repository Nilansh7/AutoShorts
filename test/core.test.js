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
const short = { durationMillis: '30000', width: 1080, height: 1920 };
const video = (id, extra = {}) => ({ id, name: `${id}.mp4`, videoMediaMetadata: short, ...extra });

function fakes(files, { insert, table = [[]], tabs = ['Sheet1'], metadata = meta } = {}) {
  const sheets = { spreadsheets: {
    get: async () => ({ data: { sheets: tabs.map((title) => ({ properties: { title } })) } }),
    values: {
      get: async () => {
        if (!tabs.length) throw new Error('Unable to parse range');
        return { data: { values: table } };
      },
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
  return { deps: { sheets, drive, youtube, metadata }, table, calls };
}
const go = (f, extra = {}) => {
  const config = { ...loadConfig(env), ...extra };
  return runChannel(config.channels[0], config, f.deps);
};
const fail = (message, extra = {}) => () => { throw Object.assign(new Error(message), extra); };

test('config: safe defaults and validation', () => {
  const c = loadConfig(env);
  assert.equal(c.privacy, 'private');
  assert.equal(c.perRun, 1);
  assert.equal(c.allowLandscape, false);
  assert.throws(() => loadConfig({}), /Missing settings/);
  assert.throws(() => loadConfig({ ...env, PRIVACY_STATUS: 'Public' }), /PRIVACY_STATUS/);
  assert.throws(() => loadConfig({ ...env, UPLOADS_PER_RUN: '0' }), /UPLOADS_PER_RUN/);
});

test('uploads once, never twice', async () => {
  const f = fakes([video('1', { md5Checksum: 'h' }), video('2', { md5Checksum: 'h' })]);
  const first = await go(f, { perRun: 5 });
  assert.equal(first.uploaded.length, 1);
  assert.equal(first.counts.duplicate, 1);
  assert.equal(f.calls[0].requestBody.status.privacyStatus, 'private');
  await go(f, { perRun: 5 });
  assert.equal(f.calls.length, 1);
});

test('old row without file ID is linked, not uploaded again', async () => {
  const f = fakes([video('1')], { table: [[], ['1.mp4', 'yoga', 'uploaded', 'link']] });
  const r = await go(f);
  assert.equal(r.added, 0);
  assert.equal(f.calls.length, 0);
  assert.equal(f.table[1][6], '1');
});

test('copy of an old row without md5 is a duplicate', async () => {
  const f = fakes([video('1', { md5Checksum: 'h' }), video('2', { md5Checksum: 'h' })],
    { table: [[], ['1.mp4', 'yoga', 'uploaded', 'link', '', '', '1']] });
  assert.equal((await go(f)).counts.duplicate, 1);
  assert.equal(f.calls.length, 0);
});

test('dry run writes nothing, even when the tab is missing', async () => {
  const f = fakes([video('1')], { tabs: [] });
  const r = await go(f, { dryRun: true });
  assert.equal(r.added, 1);
  assert.equal(f.calls.length, 0);
  assert.equal(f.table.length, 1);
});

test('quota and rate limits keep the row pending; unknown outcome stays locked', async () => {
  for (const message of ['quotaExceeded', 'userRateLimitExceeded']) {
    const f = fakes([video('1')], { insert: fail(message) });
    assert.equal((await go(f)).counts.pending, 1);
  }
  const drop = fakes([video('1')], { insert: fail('socket hang up') });
  assert.equal((await go(drop)).counts.uploading, 1);
  await go(drop);
  assert.equal(drop.calls.length, 1);
});

test('rejected upload is failed; temporary error before upload stays pending', async () => {
  const bad = fakes([video('1')], { insert: fail('invalidTitle', { status: 400 }) });
  assert.equal((await go(bad)).counts.failed, 1);
  const ai = fakes([video('1')], { metadata: fail('Groq 503: busy') });
  assert.equal((await go(ai)).counts.pending, 1);
  const dl = fakes([video('1')]);
  const get = dl.deps.drive.files.get;
  dl.deps.drive.files.get = async (p) => (p.alt ? fail('backendError', { status: 503 })() : get(p));
  assert.equal((await go(dl)).counts.pending, 1);
  assert.equal(dl.calls.length, 0);
});

test('only Shorts are uploaded', async () => {
  const long = fakes([video('1', { videoMediaMetadata: { ...short, durationMillis: '200000' } })]);
  assert.equal((await go(long)).counts.skipped, 1);
  const wide = [video('1', { videoMediaMetadata: { ...short, width: 1920, height: 1080 } })];
  assert.equal((await go(fakes(wide))).counts.skipped, 1);
  const allowed = fakes(wide);
  await go(allowed, { allowLandscape: true });
  assert.equal(allowed.calls.length, 1);
  const processing = fakes([video('1', { videoMediaMetadata: undefined })]);
  assert.equal((await go(processing)).counts.pending, 1);
  assert.equal(processing.calls.length, 0);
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
