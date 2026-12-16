const { put, del, get } = require('@vercel/blob');
const { Readable } = require('stream');

const PIN = (process.env.HAUSKREIS_PIN || '').trim();
const MAX = 4300000;
const OK = /^(image\/(jpeg|png|webp|gif)|application\/pdf|text\/plain|application\/msword|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|presentationml\.presentation|spreadsheetml\.sheet)|application\/vnd\.ms-powerpoint)$/;
const BLOB_URL = /^https:\/\/[a-z0-9.-]+\.blob\.vercel-storage\.com\/hauskreis\//;

function creds(req) {
  if (process.env.BLOB_READ_WRITE_TOKEN) return {};
  const t = req.headers['x-vercel-oidc-token'];
  return t ? { oidcToken: String(t) } : {};
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > MAX) { reject(Object.assign(new Error('gross'), { code: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

module.exports = async (req, res) => {
  if (!PIN) return res.status(500).json({ error: 'nopin' });
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) return res.status(500).json({ error: 'noblob' });
  try {
    if (req.method === 'GET') {
      const q = new URL(req.url, 'http://x').searchParams;
      if ((q.get('k') || '').trim() !== PIN) return res.status(401).send('Freischaltcode fehlt');
      const u = q.get('u') || '';
      if (!BLOB_URL.test(u)) return res.status(400).send('Ungültig');
      const r = await get(u, { access: 'private', ...creds(req) });
      if (!r || !r.stream) return res.status(404).send('Nicht gefunden');
      const name = decodeURIComponent(u.split('/').pop().split('?')[0]);
      res.setHeader('Content-Type', r.blob.contentType || 'application/octet-stream');
      res.setHeader('Content-Disposition', (q.get('dl') ? 'attachment' : 'inline') + "; filename*=UTF-8''" + encodeURIComponent(name));
      res.setHeader('Cache-Control', 'private, max-age=86400');
      Readable.fromWeb(r.stream).pipe(res);
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    if (String(req.headers['x-pin'] || '').trim() !== PIN) return res.status(401).json({ error: 'pin' });
    if (req.method === 'POST') {
      const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!OK.test(type)) return res.status(415).json({ error: 'typ' });
      const raw = decodeURIComponent(String(req.headers['x-name'] || 'datei'));
      const name = raw.replace(/[^\w.\-äöüÄÖÜß ]+/g, '_').slice(0, 80) || 'datei';
      const body = await readBody(req);
      if (!body.length) return res.status(400).json({ error: 'leer' });
      const opts = { contentType: type, addRandomSuffix: true, ...creds(req) };
      let blob, priv = false;
      try {
        blob = await put('hauskreis/' + name, body, { ...opts, access: 'public' });
      } catch (e1) {
        try {
          blob = await put('hauskreis/' + name, body, { ...opts, access: 'private' });
          priv = true;
        } catch (e2) {
          return res.status(500).json({ error: 'server', detail: String((e1 && e1.message) || e1).slice(0, 200) });
        }
      }
      return res.status(200).json({ url: blob.url, name, type, size: body.length, private: priv });
    }
    if (req.method === 'DELETE') {
      const url = String(req.headers['x-url'] || '');
      if (!BLOB_URL.test(url)) return res.status(400).json({ error: 'bad' });
      await del(url, creds(req));
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    if (e && e.code === 413) return res.status(413).json({ error: 'gross' });
    return res.status(500).json({ error: 'server', detail: String((e && e.message) || e).slice(0, 200) });
  }
};
