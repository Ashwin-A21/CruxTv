// Tests every stream in data.json and writes data.live.json with only the working ones.
// A stream is "live" if: HTTP 200, valid HLS playlist, first variant has segments,
// and the server sends CORS headers (otherwise a browser could not play it).
// Run: node check-streams.mjs   (resumable: results cached in check-cache.json)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const data = JSON.parse(readFileSync('data.json', 'utf8'));
const CACHE = 'check-cache.json';
const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
const CONC = 200, TIMEOUT = 9000;

async function get(url, ms = TIMEOUT) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal, redirect: 'follow',
      headers: { Origin: 'https://example.com', 'User-Agent': 'Mozilla/5.0' } });
    let text = '';
    if (r.ok) {
      const reader = r.body.getReader(); let n = 0; const dec = new TextDecoder();
      while (n < 200000) { const { done, value } = await reader.read(); if (done) break; n += value.length; text += dec.decode(value, { stream: true }); }
      reader.cancel().catch(() => {});
    }
    const acao = r.headers.get('access-control-allow-origin');
    return { ok: r.ok, text, cors: acao === '*' || acao === 'https://example.com', url: r.url };
  } catch { return { ok: false, text: '', cors: false, url }; }
  finally { clearTimeout(t); }
}

async function check(url) {
  const a = await get(url);
  if (!a.ok || !a.cors || !a.text.includes('#EXTM3U')) return false;
  if (a.text.includes('#EXT-X-STREAM-INF')) {
    const lines = a.text.split(/\r?\n/);
    const i = lines.findIndex(l => l.startsWith('#EXT-X-STREAM-INF'));
    const v = lines.slice(i + 1).find(l => l.trim() && !l.startsWith('#'));
    if (!v) return false;
    const b = await get(new URL(v.trim(), a.url).href);
    return b.ok && b.cors && b.text.includes('#EXTINF');
  }
  return a.text.includes('#EXTINF');
}

const urls = [...new Set(data.ch.flatMap(c => c.s.map(s => s[0])))].filter(u => !(u in cache));
console.log('to check:', urls.length, 'cached:', Object.keys(cache).length);
let done = 0, idx = 0;
async function worker() {
  while (idx < urls.length) {
    const u = urls[idx++];
    cache[u] = await check(u);
    if (++done % 500 === 0) {
      writeFileSync(CACHE, JSON.stringify(cache));
      console.log(done, '/', urls.length, 'live so far:', Object.values(cache).filter(Boolean).length);
    }
  }
}
await Promise.all(Array.from({ length: CONC }, worker));
writeFileSync(CACHE, JSON.stringify(cache));

// channels deliberately left off the site (name + country code)
const EXCLUDE = new Set(['BBC News|UK']);
const ch = [];
for (const c of data.ch) {
  if (EXCLUDE.has(c.n + '|' + c.c)) continue;
  const s = c.s.filter(x => cache[x[0]]);
  if (s.length) ch.push({ ...c, s });
}
// only keep categories/countries that still have channels
const usedCats = new Set(ch.flatMap(c => c.g)), usedCountries = new Set(ch.map(c => c.c));
const out = { ...data, ch, cats: data.cats.filter(c => usedCats.has(c[0])),
  countries: data.countries.filter(c => usedCountries.has(c[0])), checked: new Date().toISOString() };
writeFileSync('data.live.json', JSON.stringify(out));
console.log('LIVE channels:', ch.length, 'of', data.ch.length, '| live streams:', Object.values(cache).filter(Boolean).length);
