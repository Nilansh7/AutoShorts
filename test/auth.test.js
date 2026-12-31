const test = require('node:test');
const assert = require('node:assert');
const { explainAuthError } = require('../lib/auth');
const { loadConfig } = require('../lib/config');

const env = {
  GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'x', GOOGLE_REFRESH_TOKEN: 'x',
  GROQ_API_KEY: 'x', SHEET_ID: 's', DRIVE_FOLDER_ID: 'f',
};

test('unauthorized_client is explained clearly', () => {
  const err = Object.assign(new Error('unauthorized_client'), { response: { data: { error: 'unauthorized_client' } } });
  const msg = explainAuthError(err, 'GOOGLE_REFRESH_TOKEN');
  assert.match(msg, /unauthorized_client/);
  assert.match(msg, /SAME client/);
});

test('unknown auth error keeps its own text', () => {
  const msg = explainAuthError(new Error('boom'), 'X');
  assert.match(msg, /unknown_error/);
  assert.match(msg, /boom/);
});

test('secrets with trailing spaces or newlines are trimmed', () => {
  const c = loadConfig({
    ...env, GOOGLE_CLIENT_ID: ' id\n', GOOGLE_CLIENT_SECRET: 'sec \n', GOOGLE_REFRESH_TOKEN: 'tok\r\n',
  });
  assert.equal(c.clientId, 'id');
  assert.equal(c.clientSecret, 'sec');
  assert.equal(c.driveToken, 'tok');
  assert.equal(c.channels[0].refreshToken, 'tok');
});
