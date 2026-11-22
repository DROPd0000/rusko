// RUSKO progress sync: stores each profile under its sync code in Upstash Redis.
// Needs the Upstash Redis integration connected to this Vercel project
// (it adds KV_REST_API_URL / KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return res.status(503).json({ error: 'sync storage not configured' });

  const code = String((req.query && req.query.code) || '').toLowerCase();
  if (!/^[a-z0-9-]{10,40}$/.test(code)) return res.status(400).json({ error: 'bad code' });
  const key = encodeURIComponent('rusko:' + code);
  const auth = { Authorization: `Bearer ${token}` };

  try {
    if (req.method === 'GET') {
      const r = await fetch(`${url}/get/${key}`, { headers: auth });
      const j = await r.json();
      return res.status(200).json({ data: j.result ? JSON.parse(j.result) : null });
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
      if (body.length > 200000) return res.status(413).json({ error: 'too large' });
      JSON.parse(body); // must be valid JSON
      const r = await fetch(`${url}/set/${key}`, { method: 'POST', headers: auth, body });
      if (!r.ok) return res.status(502).json({ error: 'storage error' });
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: 'server error' });
  }
};
