// Vercel serverless function: translates Russian lyric lines with Claude.
// Needs the environment variable ANTHROPIC_API_KEY set in your Vercel project.
// Without it, the app falls back to the free MyMemory translator.

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(501).json({ error: 'no_key' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const lang = body && body.lang === 'en' ? 'en' : 'es';
  const lines = Array.isArray(body && body.lines) ? body.lines.slice(0, 250).map(s => String(s).slice(0, 400)) : [];
  if (!lines.length) return res.status(400).json({ error: 'no lines' });

  const target = lang === 'en' ? 'English' : 'Spanish (neutral, natural for a Mexican speaker living in Spain)';
  const prompt =
`You help a beginner learn Russian through songs. Translate each Russian song line below into ${target}.
Stay close to the literal meaning so the learner can match words, but keep it natural. Keep slang meaning, not word-for-word nonsense.
Return ONLY a JSON array of ${lines.length} strings, in the same order, one translation per input line. No notes.

Input lines (JSON):
${JSON.stringify(lines)}`;

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.PESNI_MODEL || 'claude-haiku-5-5',
        max_tokens: 8000,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    if (!r.ok) return res.status(502).json({ error: 'upstream ' + r.status });
    const j = await r.json();
    const text = (j.content || []).map(c => c.text || '').join('');
    const a = text.indexOf('['), b = text.lastIndexOf(']');
    const out = JSON.parse(text.slice(a, b + 1));
    if (!Array.isArray(out) || out.length !== lines.length) return res.status(502).json({ error: 'bad length' });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ lines: out.map(String) });
  } catch (e) {
    return res.status(500).json({ error: 'failed' });
  }
};
