// Tiny static server + MangaDex proxy (MangaDex's API doesn't allow direct browser calls).
// Run: node server.mjs   then open http://localhost:8080
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = process.env.PORT || 8080;
const mime = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/md/')) {
    try {
      const r = await fetch('https://api.mangadex.org/' + u.pathname.slice(4) + u.search, { headers: { 'User-Agent': 'live-hub/1.0' } });
      res.writeHead(r.status, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' });
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) { res.writeHead(502); res.end('{"error":"upstream"}'); }
    return;
  }
  if (u.pathname === '/img') {
    try {
      const t = new URL(u.searchParams.get('u'));
      if (t.protocol !== 'https:' || !/(^|\.)(mangadex\.org|mangadex\.network|anilist\.co|mzstatic\.com|archive\.org|tvmaze\.com|tmdb\.org)$/.test(t.hostname)) { res.writeHead(403); return res.end(); }
      const r = await fetch(t, { headers: { 'User-Agent': 'live-hub/1.0' } });
      if (!r.ok) { res.writeHead(r.status); return res.end(); }
      res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'public, max-age=604800' });
      return res.end(Buffer.from(await r.arrayBuffer()));
    } catch { res.writeHead(502); return res.end(); }
  }
  let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
  const f = normalize(join(root, p));
  if (!f.startsWith(root) || /server\.mjs|check-|build-data/.test(f)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'Content-Type': mime[extname(f)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, () => console.log('Live Hub on http://localhost:' + port));
