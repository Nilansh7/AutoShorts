// Run once on your own computer: node get_token.js
require('dotenv').config({ quiet: true });
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const { google } = require('googleapis');

let id = process.env.GOOGLE_CLIENT_ID;
let secret = process.env.GOOGLE_CLIENT_SECRET;
if (!id || !secret) {
  const file = JSON.parse(fs.readFileSync('oauth_credentials.json', 'utf8'));
  ({ client_id: id, client_secret: secret } = file.installed || file.web);
}

const REDIRECT = 'http://localhost:3000/oauth2callback';
const client = new google.auth.OAuth2(id, secret, REDIRECT);
const state = crypto.randomBytes(16).toString('hex');
const url = client.generateAuthUrl({
  access_type: 'offline',
  prompt: 'consent select_account',
  state,
  scope: [
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/youtube.upload',
  ],
});

const server = http.createServer(async (req, res) => {
  const query = new URL(req.url, REDIRECT).searchParams;
  if (!req.url.startsWith('/oauth2callback') || query.get('state') !== state) {
    res.statusCode = 404;
    return res.end();
  }
  res.end('Done. Go back to the terminal.');
  server.close();
  try {
    if (query.get('error')) throw new Error(query.get('error'));
    const { tokens } = await client.getToken(query.get('code'));
    console.log('\nRefresh token (keep it secret):\n' + tokens.refresh_token);
  } catch (err) {
    console.error('Login failed:', err.message);
    process.exitCode = 1;
  }
});
server.listen(3000, '127.0.0.1', () => console.log('Open this URL in a browser on THIS computer:\n\n' + url));
