// CruxTv server: static files, MangaDex API + image proxy, per-page SEO tags, robots/sitemap/llms.txt.
// Run: node server.mjs   then open http://localhost:8080
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = process.env.PORT || 8080;
const mime = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.ico': 'image/x-icon' };
const IMG_HOSTS = /(^|\.)(mangadex\.org|mangadex\.network)$/;
const PUBLIC_FILES = new Set(['/data.live.json', '/og.png', '/favicon.svg', '/llms.txt']);

const PAGES = {
  '/': {
    title: 'CruxTv — Watch Live TV Channels Online Free (News, Sports, Movies, Kids)',
    desc: 'Watch 2,400+ free live TV channels from 170+ countries online. News, sports, movies, music, kids and documentary channels, all checked to be working. No sign-up.',
  },
  '/manga': {
    title: 'Read Manga, Manhwa & Manhua Online Free — CruxTv',
    desc: 'Read manga, manhwa and manhua free in your browser. Browse by genre, see the latest updates, and pick up exactly where you left off. English chapters from MangaDex.',
  },
};
const escAttr = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const origin = req => {
  const proto = (req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http')).toString().split(',')[0].trim();
  const host = (req.headers['x-forwarded-host'] || req.headers.host || 'localhost').toString().split(',')[0].trim();
  return `${proto}://${host}`;
};
const send = (res, code, type, body, extra = {}) => { res.writeHead(code, { 'Content-Type': type, ...extra }); res.end(body); };

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    const path = u.pathname;

    if (path.startsWith('/md/')) {
      const r = await fetch('https://api.mangadex.org/' + path.slice(4) + u.search, { headers: { 'User-Agent': 'live-hub/1.0' } });
      return send(res, r.status, 'application/json', Buffer.from(await r.arrayBuffer()), { 'Cache-Control': 'public, max-age=300' });
    }
    if (path === '/img') {
      let t; try { t = new URL(u.searchParams.get('u')); } catch { return send(res, 400, 'text/plain', 'bad url'); }
      if (t.protocol !== 'https:' || !IMG_HOSTS.test(t.hostname)) return send(res, 403, 'text/plain', 'forbidden');
      const r = await fetch(t, { headers: { 'User-Agent': 'live-hub/1.0' } });
      if (!r.ok) return send(res, r.status, 'text/plain', '');
      return send(res, 200, r.headers.get('content-type') || 'image/jpeg', Buffer.from(await r.arrayBuffer()), { 'Cache-Control': 'public, max-age=604800' });
    }

    const o = origin(req);
    if (path === '/robots.txt') return send(res, 200, 'text/plain; charset=utf-8', `User-agent: *\nAllow: /\nDisallow: /md/\nDisallow: /img\n\nSitemap: ${o}/sitemap.xml\n`);
    if (path === '/sitemap.xml') {
      let last = new Date(); try { last = (await stat(join(root, 'data.live.json'))).mtime; } catch {}
      const d = last.toISOString().slice(0, 10);
      return send(res, 200, 'application/xml; charset=utf-8', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        [['/', 'daily', '1.0'], ['/manga', 'daily', '0.8']].map(([p, f, pr]) => `  <url><loc>${o}${p}</loc><lastmod>${d}</lastmod><changefreq>${f}</changefreq><priority>${pr}</priority></url>`).join('\n') + '\n</urlset>\n');
    }
    if (path === '/llms.txt') return send(res, 200, 'text/plain; charset=utf-8', (await readFile(join(root, 'llms.txt'), 'utf8')).replaceAll('__ORIGIN__', o), { 'Cache-Control': 'public, max-age=3600' });

    if (path === '/tv' || path === '/index.html') { res.writeHead(301, { Location: '/' + u.search }); return res.end(); }
    if (PAGES[path.replace(/\/$/, '') || '/']) {
      const key = path.replace(/\/$/, '') || '/', pg = PAGES[key];
      let html = await readFile(join(root, 'index.html'), 'utf8');
      html = html.replaceAll('__ORIGIN__', o).replaceAll('__PATH__', key === '/' ? '/' : key)
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${escAttr(pg.title)}</title>`)
        .replace(/(<meta name="description" content=")[^"]*"/, `$1${escAttr(pg.desc)}"`)
        .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${escAttr(pg.title)}"`)
        .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${escAttr(pg.desc)}"`)
        .replace(/(<meta name="twitter:title" content=")[^"]*"/, `$1${escAttr(pg.title)}"`)
        .replace(/(<meta name="twitter:description" content=")[^"]*"/, `$1${escAttr(pg.desc)}"`);
      return send(res, 200, 'text/html; charset=utf-8', html, { 'Cache-Control': 'no-cache' });
    }

    if (!PUBLIC_FILES.has(path)) return send(res, 404, 'text/plain', 'Not found');
    const f = normalize(join(root, path));
    if (!f.startsWith(root)) return send(res, 403, 'text/plain', 'forbidden');
    const b = await readFile(f);
    send(res, 200, mime[extname(f)] || 'application/octet-stream', b, { 'Cache-Control': path === '/data.live.json' ? 'public, max-age=3600' : 'public, max-age=86400' });
  } catch (e) { send(res, 502, 'text/plain', 'upstream error'); }
}).listen(port, () => console.log('CruxTv on http://localhost:' + port));
