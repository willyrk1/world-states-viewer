// Check the places view (geo/) against Wikidata: when each ruler first and last holds land there.
//   node wikidata/geocheck.mjs          list where a ruler's span in the places view disagrees
//   node wikidata/geocheck.mjs --all    also list the rulers that agree, and those with no Wikidata id
//
// A ruler (GEO.holders) names its Wikidata item with q:'Q…', or q:['Q…', 'Q…'] when its first name and its last are
// different items (Duchy of Austria … Austria-Hungary): the first gives the start, the last the end. Not st: the main
// page's states often cover a different span from the places view's rulers.
// Its span in the places view runs from the first date it holds a lane in any row to the last; start null means it
// held land when the chart opens (1200), end null that it still does.
// Wikidata's dates come from wikidata/cache/geo.json: run  node wikidata/fetch.mjs geo  after adding or changing a q.
// Differences you have reviewed and want to keep go in GEO_ACCEPT in wikidata/config.mjs: holder id -> ['start' | 'end'].
//
// Only rulers' first and last dates are checked. The dates in between (a province changing hands) have no Wikidata
// counterpart that a script can match; they are the places view's own estimates.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { CACHE, loadGeo } from './lib.mjs';
import { GEO_ACCEPT } from './config.mjs';

const file = path.join(CACHE, 'geo.json');
if (!existsSync(file)) { console.error('No wikidata/cache/geo.json yet: run  node wikidata/fetch.mjs geo'); process.exit(1); }
const wd = Object.fromEntries(JSON.parse(readFileSync(file, 'utf8')).map(c => [c.q, c]));
const all = process.argv.includes('--all');
const GEO = loadGeo();
const START = String(Math.min(...GEO.regions.map(r => r.start))); // the earliest region start; BC dates are not compared well here

// Each holder's span: the first date it holds a lane and the last date it stops (null: still holds one).
const span = {};
for (const r of GEO.regions) for (const p of r.places) p.t.forEach(([d, h], i) => {
  const ids = typeof h === 'string' ? [h] : h.map(x => x[0]);
  const next = p.t[i + 1] ? p.t[i + 1][0] : null;
  for (const id of new Set(ids)) {
    const s = (span[id] ??= { from: undefined, to: undefined, rows: new Set() });
    s.rows.add(p.name);
    if (s.from === undefined || d === null || (s.from !== null && d < s.from)) s.from = d;
    if (s.to === undefined || next === null || (s.to !== null && next > s.to)) s.to = next;
  }
});

// Two dates agree if they match at the coarser of their precisions; else how many years apart they are.
const agree = (a, b) => { const n = Math.min(a.length, b.length); return a.slice(0, n) === b.slice(0, n); };
const yrs = (a, b) => Math.abs(Number(a.slice(0, 4)) - Number(b.slice(0, 4)));

const out = [], ok = [], none = [];
for (const [id, h] of Object.entries(GEO.holders)) {
  if (h.many || !span[id]) continue;
  const qs = [h.q || []].flat(), qFirst = qs[0], qLast = qs[qs.length - 1];
  const first = wd[qFirst], last = wd[qLast];
  if (!first && !last) { none.push(`${id}\t${h.name}${qFirst || qLast ? `\t${qFirst || qLast} not in cache` : ''}`); continue; }
  const { from, to } = span[id], msgs = [];
  const acc = GEO_ACCEPT[id] || [];
  // One q for a ruler with several names names one of them: the first if the ruler starts inside the chart, else the last.
  const renamed = (h.n || []).length > 1 && qs.length === 1, useStart = !renamed || from !== null, useEnd = !renamed || from === null;
  if (first && useStart && !acc.includes('start')) {
    const inc = first.inception.map(v => v.d);
    // Only a start inside the chart can be compared; null means "already there in 1200".
    if (from !== null && inc.length && !inc.some(d => agree(d, from)))
      msgs.push({ gap: Math.min(...inc.map(d => yrs(d, from))), m: `start ${from} vs Wikidata ${inc.join(' / ')}` });
    if (from === null && inc.length && inc.every(d => Number(d.slice(0, 4)) > Number(START)))
      msgs.push({ gap: Math.min(...inc.map(d => yrs(d, START))), m: `start before ${START} vs Wikidata ${inc.join(' / ')}` });
  }
  if (last && useEnd && !acc.includes('end')) {
    const dis = last.dissolved.map(v => v.d);
    if (to !== null && dis.length && !dis.some(d => agree(d, to)))
      msgs.push({ gap: Math.min(...dis.map(d => yrs(d, to))), m: `end ${to} vs Wikidata ${dis.join(' / ')}` });
    if (to === null && dis.length)
      msgs.push({ gap: 0, m: `still holds land vs Wikidata dissolved ${dis.join(' / ')}` });
  }
  const label = `${id}\t${h.name} (${first ? first.label : last.label}${qFirst !== qLast ? ` … ${last?.label}` : ''})`;
  if (msgs.length) out.push({ gap: Math.max(...msgs.map(x => x.gap)), line: `${label}\t${msgs.map(x => x.m).join('; ')}` });
  else ok.push(label);
}
out.sort((a, b) => b.gap - a.gap);
console.log(out.map(x => `${String(x.gap).padStart(4)}y  ${x.line}`).join('\n'));
if (all) console.log(`\nAgree:\n${ok.join('\n')}\n\nNo Wikidata id:\n${none.join('\n')}`);
console.log(`\n${ok.length + out.length} rulers checked: ${out.length} differ (largest gap first); ${none.length} have no Wikidata id.`);
