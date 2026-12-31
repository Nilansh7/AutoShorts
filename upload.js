require('dotenv').config({ quiet: true });
const fs = require('fs');
const { loadConfig } = require('./lib/config');
const { clients, verifyToken } = require('./lib/auth');
const { runChannel } = require('./lib/run');
const { toMarkdown, updateDashboard } = require('./lib/report');

const summary = (text) => {
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
};

async function main() {
  const config = loadConfig();
  const report = { date: new Date().toISOString(), privacy: config.privacy, dryRun: config.dryRun, channels: [] };

  // Check the Google logins first so a bad token gives one clear message instead of a cryptic API error.
  const driveProblem = await verifyToken(config, config.driveToken, 'GOOGLE_REFRESH_TOKEN (Drive + Sheets login)');
  if (driveProblem) throw new Error(driveProblem);

  for (const channel of config.channels) {
    console.log(`\n=== Channel: ${channel.name} ===`);
    try {
      if (channel.refreshToken !== config.driveToken) {
        const problem = await verifyToken(config, channel.refreshToken, `YouTube login for channel "${channel.name}"`);
        if (problem) throw new Error(problem);
      }
      report.channels.push(await runChannel(channel, config, clients(config, channel.refreshToken)));
    } catch (err) {
      report.channels.push({ channel: channel.name, error: err.message });
    }
  }

  const markdown = toMarkdown(report);
  console.log(markdown);
  fs.writeFileSync('last_report.json', JSON.stringify(report, null, 2));
  summary(markdown);

  if (!config.dryRun) {
    const first = config.channels[0];
    await updateDashboard(clients(config, first.refreshToken).sheets, first.sheetId, report)
      .catch((e) => console.error('Dashboard update failed:', e.message));
  }
  if (report.channels.some((c) => c.error || c.failed?.length)) process.exitCode = 1;
}

main().catch((err) => {
  console.error('Fatal error:', err.message);
  fs.writeFileSync('last_report.json', JSON.stringify({ fatal: err.message }, null, 2));
  summary(`# AutoShorts failed\n\n❌ ${String(err.message).replace(/[<>]/g, ' ')}\n`);
  process.exitCode = 1;
});
