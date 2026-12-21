// Fetches the iptv-org API and writes a compact data.json for the site.
// Run: node build-data.mjs
import { writeFileSync } from 'node:fs';
const B = 'https://iptv-org.github.io/api/';
const get = async f => (await fetch(B + f + '.json')).json();
const [streams, channels, logos, cats, countries] = await Promise.all(
  ['streams', 'channels', 'logos', 'categories', 'countries'].map(get));

const chMap = new Map(channels.map(c => [c.id, c]));
const logoMap = new Map();
for (const l of logos) {
  const cur = logoMap.get(l.channel);
  const score = x => (x.in_use ? 2 : 0) + (x.feed ? 0 : 1) + (x.format === 'PNG' ? .5 : 0);
  if (!cur || score(l) > score(cur)) logoMap.set(l.channel, l);
}
const qNum = q => parseInt(q) || 0;
const byKey = new Map();
for (const s of streams) {
  const c = s.channel ? chMap.get(s.channel) : null;
  if (c && (c.is_nsfw || c.closed)) continue;
  if (!c && /xxx|adult|porn|18\+/i.test(s.title)) continue;
  const key = c ? c.id : 'x:' + s.title;
  let e = byKey.get(key);
  if (!e) {
    e = { n: c ? c.name : s.title.replace(/\s*\(.*?\)\s*/g, '').trim() || s.title,
      c: c ? c.country : '', g: c ? c.categories : [], l: c && logoMap.get(c.id)?.url || '', s: [] };
    byKey.set(key, e);
  }
  e.s.push([s.url, s.quality || '', s.user_agent || s.referrer ? 1 : 0]);
}
const list = [...byKey.values()];
for (const e of list) e.s.sort((a, b) => a[2] - b[2] || qNum(b[1]) - qNum(a[1]));
list.sort((a, b) => a.n.localeCompare(b.n));
const out = {
  cats: cats.filter(c => c.id !== 'xxx').map(c => [c.id, c.name]),
  countries: countries.map(c => [c.code, c.name, c.flag]),
  ch: list,
  built: new Date().toISOString(),
};
writeFileSync('data.json', JSON.stringify(out));
console.log('channels:', list.length, 'streams:', list.reduce((a, e) => a + e.s.length, 0));
