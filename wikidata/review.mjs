// List Wikidata candidates (from fetch.mjs) that are not yet in data/, so you can decide what to add.
//   node wikidata/review.mjs                 everything not yet in data/ (TSV to stdout)
//   node wikidata/review.mjs --all           include the hidden non-state classes too
//   node wikidata/review.mjs --stub Q123 …   print data/ lines ready to paste for these items
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { CACHE, loadData } from './lib.mjs';
import { NOT_STATES, IGNORE } from './config.mjs';

const cands = JSON.parse(readFileSync(path.join(CACHE, 'candidates.json'), 'utf8'));
const byQ = Object.fromEntries(cands.map(c => [c.q, c]));
const { states } = loadData();
const have = new Set(states.flatMap(x => (x.o.q ? [x.o.q] : [])));
const idOfQ = Object.fromEntries(states.filter(x => x.o.q).map(x => [x.o.q, x.id]));

// Rough region guess from coordinates [lon, lat]. Only a suggestion; check it.
export function regionOf(c) {
  if (!c) return '??';
  const [lon, lat] = c;
  if (lon < -30 && lon > -130) return 'am';
  if (lon <= -130 || lon > 150) return 'se';
  if (lat < 15 && lon > -20 && lon < 52) return 'af';
  if (lat >= 35 && lon < 27) return 'eu';
  if (lat >= 41 && lon < 40) return 'eu';
  if (lat >= 36 && lon >= 40 && lon < 90) return 'ca';
  if (lat >= 15 && lon < 63) return 'me';
  if (lon >= 60 && lon < 92 && lat < 37) return 'sa';
  if (lon >= 92 && lat >= 22) return 'ea';
  return 'se';
}
const first = arr => (arr.find(v => v.pref) || [...arr].sort((a, b) => a.d.localeCompare(b.d))[0])?.d ?? '';
const isState = c => c.classes.some(k => !NOT_STATES[k.q]);
const links = c => [...c.replaces, ...c.follows].map(o => (idOfQ[o.q] ? '@' + idOfQ[o.q] : o.label || o.q));
const linksTo = c => [...c.replacedBy, ...c.followedBy].map(o => (idOfQ[o.q] ? '@' + idOfQ[o.q] : o.label || o.q));

const args = process.argv.slice(2);
if (args[0] === '--stub') {
  // A starting point for a data/ line. Pick a short id, check dates and links by hand.
  for (const q of args.slice(1)) {
    const c = byQ[q]; if (!c) { console.error(`${q}: not in cache`); continue; }
    const id = (c.label || q).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 20);
    const s = first(c.inception), e = first(c.dissolved);
    const f = [...c.replaces, ...c.follows].map(o => idOfQ[o.q]).filter(Boolean);
    const t = [...c.replacedBy, ...c.followedBy].map(o => idOfQ[o.q]).filter(Boolean);
    const o = [`q:'${q}'`, f.length ? `f:${JSON.stringify(f).replace(/"/g, "'")}` : '', t.length ? `t:${JSON.stringify(t).replace(/"/g, "'")}` : ''].filter(Boolean).join(',');
    console.log(`// ${regionOf(c.coord)}  ${c.label}`);
    console.log(`['${id}',${JSON.stringify(c.label).replace(/^"|"$/g, "'")},${s && Number(s.slice(0, 4)) >= 1800 ? `'${s}'` : 'null'},${e && Number(e.slice(0, 4)) <= 2100 ? `'${e}'` : 'null'},{${o}}],`);
  }
} else {
  const all = args.includes('--all');
  console.log(['q', 'label', 'region?', 'from', 'to', 'sitelinks', 'classes', 'replaces/follows', 'replaced by/followed by'].join('\t'));
  for (const c of cands) {
    if (have.has(c.q) || IGNORE[c.q]) continue;
    if (!all && !isState(c)) continue;
    console.log([c.q, c.label, regionOf(c.coord), first(c.inception), first(c.dissolved), c.sitelinks,
      c.classes.map(k => k.label || k.q).join(', '), links(c).join(', '), linksTo(c).join(', ')].join('\t'));
  }
}
