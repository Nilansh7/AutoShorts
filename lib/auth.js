const { google } = require('googleapis');

const HINTS = {
  unauthorized_client:
    'This refresh token was NOT created by the GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET stored in GitHub secrets '
    + '(or the client is not a Desktop app). Run `npm run token` again with the SAME client JSON whose ID and secret '
    + 'are in the secrets, then replace the token secret with the new value.',
  invalid_grant:
    'The refresh token expired or was revoked. If the consent screen is in "Testing" mode, tokens die after 7 days: '
    + 'publish the app (In production), then create a new token with `npm run token`.',
  invalid_client:
    'GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is wrong (check for a copy-paste mistake or a client that was deleted).',
};

// Turns a Google OAuth error into one readable line. Never includes any secret value.
function explainAuthError(err, label) {
  const data = err.response?.data || {};
  const code = data.error
    || (String(err.message).match(/unauthorized_client|invalid_grant|invalid_client/) || [])[0]
    || 'unknown_error';
  const detail = data.error_description ? ` (${data.error_description})` : '';
  return `${label}: ${code}${detail}. ${HINTS[code] || String(err.message).slice(0, 300)}`;
}

// Returns '' if the refresh token works with this client, otherwise a readable problem description.
async function verifyToken(config, token, label) {
  const c = new google.auth.OAuth2(config.clientId, config.clientSecret);
  c.setCredentials({ refresh_token: token });
  try {
    await c.getAccessToken();
    return '';
  } catch (err) {
    return explainAuthError(err, label);
  }
}

function clients(config, youtubeToken) {
  const auth = (token) => {
    const c = new google.auth.OAuth2(config.clientId, config.clientSecret);
    c.setCredentials({ refresh_token: token });
    return c;
  };
  const main = auth(config.driveToken);
  return {
    drive: google.drive({ version: 'v3', auth: main }),
    sheets: google.sheets({ version: 'v4', auth: main }),
    youtube: google.youtube({ version: 'v3', auth: auth(youtubeToken) }),
  };
}

module.exports = { clients, verifyToken, explainAuthError };
