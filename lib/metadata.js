const TOPICS = require('./topics');

const FORMATS = ['question', 'bold claim', 'how-to', 'warning', 'numbered list', 'little-known fact'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildPrompt(video, channel, topicMode) {
  const subject = topicMode === 'random'
    ? `Topic: ${pick(TOPICS)}`
    : `File name: ${video.filename}\nDrive folder: ${video.genre}\nCreator notes: ${video.notes || 'none'}`;
  return `Write YouTube Shorts metadata in ${channel.language}.
Channel niche: ${channel.niche || 'infer from the folder name'}
${subject}
Preferred title style: ${pick(FORMATS)}

Rules: describe only what the details above support. If the file name is meaningless, stay general to the folder or niche.
No invented facts, no medical cures, no guaranteed results.
Title: 40-70 characters, no markdown. Description: 2-3 sentences. Hashtags: 5-7. Tags: 8-12.
Reply with JSON only: {"title":"","description":"","hashtags":["#shorts"],"tags":[""]}`;
}

function cleanMetadata(raw) {
  const clean = (s) => String(s || '').replace(/[<>]/g, '').replace(/\*\*/g, '').trim();
  const title = Array.from(clean(raw.title).replace(/\s+/g, ' ')).slice(0, 100).join('');
  if (!title) throw new Error('AI returned an empty title');

  const hashtags = [...new Set(['#shorts', ...(raw.hashtags || [])
    .map((h) => '#' + clean(h).replace(/[#\s]/g, '').toLowerCase())
    .filter((h) => h.length > 1)])].slice(0, 7);
  const body = Array.from(clean(raw.description)).slice(0, 1200).join('');
  const description = `${body}\n\n${hashtags.join(' ')}`.trim();

  const tags = [];
  let size = 0;
  for (const t of raw.tags || []) {
    const tag = clean(t).replace(/[,"#]/g, '');
    size += tag.length + 3;
    if (tag && size <= 450 && !tags.includes(tag)) tags.push(tag);
  }
  return { title, description, tags };
}

async function generateMetadata(video, channel, config, { fetchFn = fetch, wait = sleep } = {}) {
  const prompt = buildPrompt(video, channel, config.topicMode);
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetchFn('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.groqKey}` },
        body: JSON.stringify({
          model: config.groqModel,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.8,
          response_format: { type: 'json_object' },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const err = new Error(`Groq ${res.status}: ${data.error?.message || 'request failed'}`);
        err.fatal = [400, 401, 403, 404].includes(res.status) && !/json/i.test(err.message);
        throw err;
      }
      return cleanMetadata(JSON.parse(data.choices[0].message.content));
    } catch (err) {
      lastError = err;
      if (err.fatal || attempt === 3) break;
      await wait(attempt * 5000);
    }
  }
  throw lastError;
}

module.exports = { generateMetadata, cleanMetadata, buildPrompt };
