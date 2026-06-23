const fs = require('fs');
const http = require('http');
const url = require('url');
const { google } = require('googleapis');

// Load your OAuth client credentials
const credentials = JSON.parse(fs.readFileSync('oauth_credentials.json', 'utf8'));
const { client_secret, client_id, redirect_uris } = credentials.installed;

// We use a local redirect so we can capture the code automatically
const REDIRECT_URI = 'http://localhost:3000/oauth2callback';

const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, REDIRECT_URI);

// Scopes needed: upload videos + manage them
const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube'];

const authUrl = oAuth2Client.generateAuthUrl({
  access_type: 'offline', // IMPORTANT: this is what gives us a refresh token
  prompt: 'consent',      // forces Google to always send a refresh token
  scope: SCOPES,
});

console.log('\nOpening browser for Google login...\n');
console.log('If it does not open automatically, paste this URL into your browser:\n');
console.log(authUrl + '\n');

// Start a temporary local server to catch the redirect
const server = http
  .createServer(async (req, res) => {
    if (req.url.indexOf('/oauth2callback') > -1) {
      const qs = new url.URL(req.url, REDIRECT_URI).searchParams;
      const code = qs.get('code');

      res.end('Login successful! You can close this tab and go back to your terminal.');
      server.close();

      try {
        const { tokens } = await oAuth2Client.getToken(code);
        console.log('\n=================================');
        console.log('SUCCESS! Here are your tokens:\n');
        console.log('Refresh Token:', tokens.refresh_token);
        console.log('Access Token:', tokens.access_token);
        console.log('=================================\n');
        console.log('IMPORTANT: Copy the Refresh Token above and save it somewhere safe.');
        console.log('This is what we will use in GitHub Secrets later.\n');
      } catch (err) {
        console.error('Error retrieving access token', err);
      }
    }
  })
  .listen(3000, () => {
    console.log('Waiting for you to log in via the URL above...\n');
  });
