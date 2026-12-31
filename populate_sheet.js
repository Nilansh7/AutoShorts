// Adds new Drive videos to the sheet without uploading anything.
require('dotenv').config({ quiet: true });
const { loadConfig } = require('./lib/config');
const { clients } = require('./lib/auth');
const { runChannel } = require('./lib/run');

async function main() {
  const config = { ...loadConfig(), perRun: 0, dryRun: false };
  for (const channel of config.channels) {
    const r = await runChannel(channel, config, clients(config, channel.refreshToken));
    console.log(`${r.channel}: added ${r.added} new videos`);
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exitCode = 1;
});
