const DB_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const DB_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const PIN = (process.env.HAUSKREIS_PIN || '').trim();
const KINDS = ['anliegen', 'treffen'];

async function redis(cmd) {
  const r = await fetch(DB_URL, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + DB_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd)
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || 'redis');
  return j.result;
}

function clean(patch) {
  const out = {};
  for (const [key, v] of Object.entries(patch)) {
    if (key === 'id' || !/^[a-zA-Z]{1,30}$/.test(key)) continue;
    if (typeof v === 'string') out[key] = v.slice(0, 6000);
    else if (typeof v === 'number' || typeof v === 'boolean') out[key] = v;
    else if (Array.isArray(v) && key === 'anhaenge') out[key] = v.filter(x => x && typeof x === 'object' && typeof x.url === 'string' && /^https:\/\/[a-z0-9.-]+\.blob\.vercel-storage\.com\//.test(x.url)).slice(0, 40).map(x => ({ url: x.url.slice(0, 500), name: String(x.name || '').slice(0, 80), type: String(x.type || '').slice(0, 120), size: Number(x.size) || 0, private: x.private === true }));
    else if (Array.isArray(v)) out[key] = v.filter(x => typeof x === 'string').slice(0, 200).map(x => x.slice(0, 64));
  }
  return out;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!DB_URL || !DB_TOKEN) return res.status(500).json({ error: 'nodb' });
  if (!PIN) return res.status(500).json({ error: 'nopin' });
  if (String(req.headers['x-pin'] || '').trim() !== PIN) return res.status(401).json({ error: 'pin' });
  try {
    if (req.method === 'GET') {
      const out = {};
      for (const k of KINDS) {
        const flat = (await redis(['HGETALL', 'hk:' + k])) || [];
        const list = [];
        for (let i = 0; i < flat.length; i += 2) {
          try { list.push({ ...JSON.parse(flat[i + 1]), id: flat[i] }); } catch (e) {}
        }
        out[k] = list;
      }
      return res.status(200).json(out);
    }
    let b = req.body || {};
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
    const k = b.k, id = String(b.id || '');
    if (!KINDS.includes(k) || !/^[a-z0-9]{6,32}$/.test(id)) return res.status(400).json({ error: 'bad' });
    if (req.method === 'POST') {
      const old = await redis(['HGET', 'hk:' + k, id]);
      const obj = { ...(old ? JSON.parse(old) : {}), ...(b.patch && typeof b.patch === 'object' && !Array.isArray(b.patch) ? clean(b.patch) : {}) };
      if (typeof b.pray === 'string' && /^[a-z0-9]{6,40}$/.test(b.pray)) {
        const s = new Set(Array.isArray(obj.beter) ? obj.beter : []);
        s.has(b.pray) ? s.delete(b.pray) : s.add(b.pray);
        obj.beter = [...s];
      }
      const json = JSON.stringify(obj);
      if (json.length > 20000) return res.status(413).json({ error: 'gross' });
      await redis(['HSET', 'hk:' + k, id, json]);
      return res.status(200).json({ item: { ...obj, id } });
    }
    if (req.method === 'DELETE') {
      await redis(['HDEL', 'hk:' + k, id]);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    return res.status(500).json({ error: 'server' });
  }
};
