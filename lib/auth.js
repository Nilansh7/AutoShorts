const { google } = require('googleapis');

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

module.exports = { clients };
