// "Identify all" on your own Mac: a free vision model (Qwen2.5-VL) running in Ollama,
// reached through tools/lens_proxy.py and Tailscale (https, only your own devices).
// Two steps, because the 7B model is good at finding objects but poor when also asked for Russian:
//   1. find objects: English label + box   2. translate the new labels (text only)
const MAC_MODEL = 'qwen2.5vl:7b';
const MAC_MAX = 12;

// Ollama resizes every picture for Qwen to between ~0.8 and 1.0 megapixels, with sides that are
// multiples of 28, and Qwen's boxes are in that resized picture. Sending it at exactly that size
// keeps the boxes in our own pixels. (Measured with Ollama 0.40: boxes match to a few pixels.)
function qwenSize(w, h, min = 802816, max = 1003520, f = 28) {
  let W = Math.max(f, Math.round(w / f) * f), H = Math.max(f, Math.round(h / f) * f);
  if (W * H > max) { const b = Math.sqrt((w * h) / max); W = Math.floor(w / b / f) * f; H = Math.floor(h / b / f) * f; }
  else if (W * H < min) { const b = Math.sqrt(min / (w * h)); W = Math.ceil(w * b / f) * f; H = Math.ceil(h * b / f) * f; }
  return [W, H];
}

const DETECT_SCHEMA = { type: 'object', required: ['objects'], properties: { objects: { type: 'array', items: {
  type: 'object', required: ['label', 'bbox_2d'], properties: { label: { type: 'string' }, bbox_2d: { type: 'array', items: { type: 'number' } } } } } } };
const DETECT_PROMPT = `Locate every distinct, clearly visible object in this image (at most ${MAC_MAX}) and output their bounding boxes in JSON format. Use a short everyday English noun as each label.`;

const TR_SCHEMA = { type: 'object', required: ['items'], properties: { items: { type: 'array', items: {
  type: 'object', required: ['en', 'ru', 'es'], properties: { en: { type: 'string' }, ru: { type: 'string' }, es: { type: 'string' } } } } } };
const trPrompt = words => 'These are names of objects seen in a photo. Translate each English noun into the everyday Russian noun '
  + '(nominative, lowercase, Cyrillic) and the everyday Spanish noun used in Spain (lowercase, no article). Keep the same order.\n' + words.join('\n');

// Words Lens already knows (checked by hand, with stress) win over the model's, keyed by English.
const KNOWN = {};
for (const [cls, [ru, en, es]] of Object.entries(WORDS)) KNOWN[cls] = KNOWN[en.toLowerCase()] = { ru, es };
const trCache = {}; // English -> {ru, es} translated earlier this session

const macBase = url => url.trim().replace(/\/+$/, '');

async function macPing(url) {
  const r = await fetch(macBase(url) + '/api/tags', { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  return (j.models || []).some(m => m.name === MAC_MODEL || m.model === MAC_MODEL);
}

async function macChat(url, content, format, images) {
  const r = await fetch(macBase(url) + '/api/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(120000),
    body: JSON.stringify({ model: MAC_MODEL, stream: false, keep_alive: '30m', format, options: { temperature: 0 },
      messages: [{ role: 'user', content, ...(images ? { images } : {}) }] }),
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return JSON.parse((await r.json()).message.content);
}

// image: base64 JPEG of size w x h (from qwenSize). Returns [{ru, en, es, box:[x1,y1,x2,y2]}] in its pixels.
async function askMac(url, image, w, h) {
  const clamp = (v, max) => Math.min(max, Math.max(0, Number(v) || 0));
  const seen = new Set(), found = [];
  for (const o of (await macChat(url, DETECT_PROMPT, DETECT_SCHEMA, [image])).objects || []) {
    if (!o || !o.label || !Array.isArray(o.bbox_2d) || o.bbox_2d.length !== 4) continue;
    const en = String(o.label).toLowerCase().trim();
    const [x1, y1, x2, y2] = o.bbox_2d;
    const box = [clamp(Math.min(x1, x2), w), clamp(Math.min(y1, y2), h), clamp(Math.max(x1, x2), w), clamp(Math.max(y1, y2), h)];
    if (box[2] - box[0] < 6 || box[3] - box[1] < 6) continue;
    const key = en + box.map(v => Math.round(v / 20)).join(',');
    if (seen.has(key)) continue; // the model sometimes repeats an object
    seen.add(key); found.push({ en, box });
    if (found.length >= MAC_MAX) break;
  }
  const todo = [...new Set(found.map(o => o.en))].filter(en => !KNOWN[en] && !trCache[en]);
  if (todo.length) {
    try {
      const items = (await macChat(url, trPrompt(todo), TR_SCHEMA)).items || [];
      items.forEach((it, i) => { const named = it && String(it.en || '').toLowerCase().trim(); const en = todo.includes(named) ? named : todo[i]; if (en && it && it.ru) trCache[en] = { ru: String(it.ru).toLowerCase(), es: String(it.es || '').toLowerCase() }; });
    } catch (e) { console.warn('translate', e); } // still show the English words
  }
  return found.map(o => ({ ...o, ...(KNOWN[o.en] || trCache[o.en] || { ru: '', es: '' }) }));
}
