const { ensureTab, write } = require('./sheet');

const STATES = ['pending', 'uploading', 'uploaded', 'failed', 'skipped', 'duplicate'];
const cell = (s) => String(s).replace(/[|\r\n<>]/g, ' ');

function toMarkdown(report) {
  const out = [`# AutoShorts run ${report.date}`, `Privacy: ${report.privacy}${report.dryRun ? ' (dry run)' : ''}`];
  for (const c of report.channels) {
    out.push(`\n## ${cell(c.channel)}`);
    if (c.error) out.push(`❌ ${cell(c.error)}`);
    out.push(`New: ${c.added || 0} | ${STATES.map((s) => `${s}: ${c.counts?.[s] || 0}`).join(' | ')}`);
    for (const u of c.uploaded || []) out.push(`- ✅ ${cell(u.title)} (${u.privacy}) ${u.link}`);
    for (const f of c.failed || []) out.push(`- ❌ ${cell(f.filename)}: ${cell(f.error)}`);
    for (const s of c.skipped || []) out.push(`- ⏭️ ${cell(s)}`);
  }
  return out.join('\n') + '\n';
}

async function updateDashboard(sheets, sheetId, report) {
  await ensureTab(sheets, sheetId, 'Dashboard');
  const rows = [['channel', 'last_run', ...STATES, 'last_error']];
  for (const c of report.channels) {
    rows.push([c.channel, report.date, ...STATES.map((s) => c.counts?.[s] || 0),
      c.error || c.failed?.at(-1)?.error || '']);
  }
  await write(sheets, sheetId, 'Dashboard', `A1:I${rows.length}`, rows);
}

module.exports = { toMarkdown, updateDashboard };
