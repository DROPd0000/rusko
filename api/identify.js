// RUSKO Lens "Identify everything": asks Claude to name the objects in one photo
// in Russian (with stress), English and Spanish, with a box around each.
// Needs two environment variables in the Vercel project:
//   ANTHROPIC_API_KEY  - from platform.claude.com (billed per photo)
//   LENS_PASSCODE      - any word you choose; the app sends it so strangers can't use your key
const crypto = require('crypto');

const MODEL = 'claude-opus-5-5';
const MAX_OBJECTS = 15;

const SCHEMA = {
  type: 'object',
  properties: {
    objects: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ru: { type: 'string', description: 'Russian noun, nominative, with + right after the stressed vowel' },
          en: { type: 'string', description: 'English noun' },
          es: { type: 'string', description: 'Spanish (Spain) noun' },
          box: { type: 'array', items: { type: 'number' }, description: '[x1, y1, x2, y2] in pixels' },
        },
        required: ['ru', 'en', 'es', 'box'],
        additionalProperties: false,
      },
    },
  },
  required: ['objects'],
  additionalProperties: false,
};

const prompt = (w, h) => `This photo is ${w} x ${h} pixels. It comes from a language learner's phone camera.
List the distinct, clearly visible physical objects in it (at most ${MAX_OBJECTS}, the most prominent first). Include people, animals, furniture, food, clothing, plants and parts of the room when they are clear.
For each object give:
- ru: the everyday Russian noun in the nominative (singular unless the thing is normally plural, like "часы" or "очки"), lowercase, with a "+" right after the stressed vowel (e.g. "ла+мпа", "окно+"). Leave out "+" for one-syllable words and words where the stress falls on ё.
- en: the everyday English noun, lowercase, no article.
- es: the everyday Spanish noun as used in Spain, lowercase, no article.
- box: [x1, y1, x2, y2], the object's bounding box in absolute pixel coordinates of this ${w} x ${h} image, origin at the top left.
Use simple, common words a beginner would want to learn. Don't list the same kind of object twice unless the copies are far apart.`;

const sameSecret = (a, b) => {
  const h = s => crypto.createHash('sha256').update(String(s)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });

  const pass = process.env.LENS_PASSCODE;
  if (!process.env.ANTHROPIC_API_KEY || !pass) {
    return res.status(503).json({ error: 'not configured', message: 'Identify isn\'t set up yet: add ANTHROPIC_API_KEY and LENS_PASSCODE in Vercel and redeploy.' });
  }
  if (!sameSecret(req.headers['x-lens-pass'] || '', pass)) return res.status(401).json({ error: 'bad passcode' });

  const { image, width, height } = req.body || {};
  const w = Math.round(Number(width)), h = Math.round(Number(height));
  if (typeof image !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(image) || image.length > 3_000_000
      || !(w > 0 && w <= 2576 && h > 0 && h <= 2576)) {
    return res.status(400).json({ error: 'bad image' });
  }

  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic();
  try {
    const msg = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4096,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default', // if a safety check declines, the API retries on Anthropic's recommended model
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
          { type: 'text', text: prompt(w, h) },
        ],
      }],
    });
    if (msg.stop_reason === 'refusal') return res.status(422).json({ error: 'refused', message: 'Claude couldn\'t label this picture. Try another one.' });

    const text = (msg.content.find(b => b.type === 'text') || {}).text || '{}';
    const clamp = (v, max) => Math.min(max, Math.max(0, Number(v) || 0));
    const objects = (JSON.parse(text).objects || [])
      .filter(o => o && o.ru && o.en && o.es && Array.isArray(o.box) && o.box.length === 4)
      .slice(0, MAX_OBJECTS)
      .map(o => {
        const [x1, y1, x2, y2] = o.box;
        return { ru: String(o.ru), en: String(o.en), es: String(o.es),
          box: [clamp(Math.min(x1, x2), w), clamp(Math.min(y1, y2), h), clamp(Math.max(x1, x2), w), clamp(Math.max(y1, y2), h)] };
      });
    return res.status(200).json({ objects });
  } catch (e) {
    console.error('identify failed', e && e.status, e && e.message);
    if (e instanceof Anthropic.RateLimitError) return res.status(429).json({ error: 'busy', message: 'Too many requests right now. Wait a moment and try again.' });
    if (e instanceof Anthropic.AuthenticationError) return res.status(500).json({ error: 'key', message: 'The ANTHROPIC_API_KEY in Vercel isn\'t valid.' });
    if (e instanceof Anthropic.APIConnectionError) return res.status(502).json({ error: 'network' });
    if (e instanceof Anthropic.APIError && e.status === 400 && /credit/i.test(e.message)) return res.status(402).json({ error: 'credit', message: 'The Anthropic account is out of API credit.' });
    return res.status(502).json({ error: 'failed' });
  }
};
