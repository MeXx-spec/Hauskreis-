const { put, del } = require('@vercel/blob');

const PIN = (process.env.HAUSKREIS_PIN || '').trim();
const MAX = 4300000;
const OK = /^(image\/(jpeg|png|webp|gif)|application\/pdf|text\/plain|application\/msword|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|presentationml\.presentation|spreadsheetml\.sheet)|application\/vnd\.ms-powerpoint)$/;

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
  res.setHeader('Cache-Control', 'no-store');
  if (!PIN) return res.status(500).json({ error: 'nopin' });
  if (String(req.headers['x-pin'] || '').trim() !== PIN) return res.status(401).json({ error: 'pin' });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(500).json({ error: 'noblob' });
  try {
    if (req.method === 'POST') {
      const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!OK.test(type)) return res.status(415).json({ error: 'typ' });
      const raw = decodeURIComponent(String(req.headers['x-name'] || 'datei'));
      const name = raw.replace(/[^\w.\-äöüÄÖÜß ]+/g, '_').slice(0, 80) || 'datei';
      const body = await readBody(req);
      if (!body.length) return res.status(400).json({ error: 'leer' });
      const blob = await put('hauskreis/' + name, body, { access: 'public', contentType: type, addRandomSuffix: true });
      return res.status(200).json({ url: blob.url, name, type, size: body.length });
    }
    if (req.method === 'DELETE') {
      const url = String(req.headers['x-url'] || '');
      if (!/^https:\/\/[a-z0-9.-]+\.blob\.vercel-storage\.com\/hauskreis\//.test(url)) return res.status(400).json({ error: 'bad' });
      await del(url);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'method' });
  } catch (e) {
    if (e && e.code === 413) return res.status(413).json({ error: 'gross' });
    return res.status(500).json({ error: 'server' });
  }
};
