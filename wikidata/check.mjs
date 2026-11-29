// Compare the states in data/ that have q:'Q…' against Wikidata (wikidata/cache/tagged.json).
//   node wikidata/fetch.mjs ids   refresh the cache for tagged states first
//   node wikidata/check.mjs       list where data/ and Wikidata disagree
//
// Differences you have reviewed and want to keep go in ACCEPT in wikidata/config.mjs.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { CACHE, loadData } from './lib.mjs';
import { ACCEPT, FETCH } from './config.mjs';

const file = path.join(CACHE, 'tagged.json');
if (!existsSync(file)) { console.error('No wikidata/cache/tagged.json yet: run  node wikidata/fetch.mjs ids'); process.exit(1); }
const wd = Object.fromEntries(JSON.parse(readFileSync(file, 'utf8')).map(c => [c.q, c]));
const { states } = loadData();
const byQ = {};
for (const x of states) if (x.o.q) (byQ[x.o.q] ??= []).push(x.id);

// Two dates agree if they match at the coarser of their precisions.
const agree = (a, b) => { const n = Math.min(a.length, b.length); return a.slice(0, n) === b.slice(0, n); };
const accepted = (id, what) => (ACCEPT[id] || []).includes(what);
let issues = 0, missing = 0;
const out = [];
for (const x of states) {
  if (!x.o.q) continue;
  const c = wd[x.o.q];
  if (!c) { missing++; out.push(`${x.id}\t${x.o.q}\tnot in cache (run: node wikidata/fetch.mjs ids)`); continue; }
  const msgs = [];
  const inc = c.inception.map(v => v.d), dis = c.dissolved.map(v => v.d);
  // start: only compare when ours is a real date inside the chart (null = "before the chart starts")
  if (x.s && !accepted(x.id, 'start')) {
    if (!inc.length) msgs.push(`start ${x.s}: Wikidata has no inception`);
    else if (!inc.some(d => agree(d, x.s))) msgs.push(`start ${x.s} vs Wikidata ${inc.join(' / ')}`);
  }
  if (!x.s && !accepted(x.id, 'start') && inc.length && inc.every(d => Number(d.slice(0, 4)) >= FETCH.from))
    msgs.push(`start null (before ${FETCH.from}) vs Wikidata ${inc.join(' / ')}`);
  if (!accepted(x.id, 'end')) {
    if (x.e && !dis.length) msgs.push(`end ${x.e}: Wikidata has no dissolution`);
    else if (x.e && !dis.some(d => agree(d, x.e))) msgs.push(`end ${x.e} vs Wikidata ${dis.join(' / ')}`);
    else if (!x.e && dis.length) msgs.push(`end null (still exists) vs Wikidata ${dis.join(' / ')}`);
  }
  // links Wikidata knows about that data/ does not have, among states we have
  if (!accepted(x.id, 'links')) {
    const ours = new Set([...(x.o.f || []), ...(x.o.t || []), x.o.r].filter(Boolean));
    for (const s of states) if ((s.o.f || []).includes(x.id) || (s.o.t || []).includes(x.id) || s.o.r === x.id) ours.add(s.id);
    const theirs = [...c.replaces, ...c.follows, ...c.replacedBy, ...c.followedBy];
    const extra = [...new Set(theirs.flatMap(o => byQ[o.q] || []))].filter(id => id !== x.id && !ours.has(id));
    if (extra.length) msgs.push(`Wikidata links it to ${extra.join(', ')}; data/ does not`);
  }
  if (msgs.length) { issues++; out.push(`${x.id}\t${x.o.q}\t${c.label}\t${msgs.join('; ')}`); }
}
console.log(out.join('\n'));
const tagged = states.filter(x => x.o.q).length;
console.log(`\n${tagged} of ${states.length} states have a Wikidata id; ${issues} differ${missing ? `; ${missing} not in cache` : ''}.`);
