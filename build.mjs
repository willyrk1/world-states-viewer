// Check the data, then assemble index.html (one self-contained page) from
// head.html + data/*.js (order in data/files.json) + display.js + app.js.
//   node build.mjs            check and build (stops on errors; warnings are printed)
//   node build.mjs --check    check only
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = f => readFileSync(path.join(here, f), 'utf8');
const files = JSON.parse(read('data/files.json')).map(f => 'data/' + f);
const sources = [...files, 'display.js'].map(f => [f, read(f)]);

// ---- checks ----
const ctx = vm.createContext({});
for (const [f, src] of sources) vm.runInContext(src, ctx, { filename: f });
const { REGIONS, DATA, EVENTS, DISPLAY } = vm.runInContext('({REGIONS, DATA, EVENTS, DISPLAY})', ctx);
const errors = [], warnings = [];
const DATE = /^-?\d{1,4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
// '-753-04-21' = 21 April 753 BC; 1 BC sits at 0 on the number line (no year 0)
const num = s => { const bc = s[0] === '-'; const [y, m = 1, d = 1] = (bc ? s.slice(1) : s).split('-').map(Number); return (bc ? 1 - y : y) + (m - 1) / 12 + (d - 1) / 365; };
const ids = new Map();
for (const reg of REGIONS) {
  if (!DATA[reg.id]) errors.push(`region '${reg.id}' has no data file`);
  for (const row of DATA[reg.id] || []) {
    const [id, name, s, e, o = {}] = row;
    const at = `${reg.id}/${id}`;
    if (!/^[a-z][a-z0-9_]*$/.test(id)) errors.push(`${at}: id must be lower-case letters, digits, _`);
    if (ids.has(id)) errors.push(`${at}: duplicate id (also in ${ids.get(id).reg})`);
    ids.set(id, { reg: reg.id, name, s, e, o });
    for (const [k, v] of [['start', s], ['end', e]]) if (v != null && !DATE.test(v)) errors.push(`${at}: bad ${k} date '${v}'`);
    if (s && e && num(e) < num(s)) errors.push(`${at}: ends before it starts`);
    if (e && num(e) < num(String(DISPLAY.startYear))) warnings.push(`${at}: ends before the chart starts (${DISPLAY.startYear})`);
    const known = new Set(['f', 't', 'r', 'n', 'lim', 'q', 'note', 'aka', 'began', 'ended']);
    for (const k of Object.keys(o)) if (!known.has(k)) warnings.push(`${at}: unknown option '${k}'`);
    if (o.q && !/^Q\d+$/.test(o.q)) errors.push(`${at}: q must look like 'Q123'`);
    if (o.n) {
      let last = -Infinity;
      o.n.forEach(([d], i) => {
        if (i > 0 && (d == null || !DATE.test(d))) errors.push(`${at}: name ${i} needs a date`);
        if (d && DATE.test(d)) { if (num(d) < last) errors.push(`${at}: names out of order`); last = num(d); if (e && num(d) > num(e)) errors.push(`${at}: name dated after the end`); }
      });
    }
  }
}
for (const [id, x] of ids) {
  for (const k of ['f', 't']) for (const ref of x.o[k] || []) if (!ids.has(ref)) errors.push(`${x.reg}/${id}: ${k} refers to unknown id '${ref}'`);
  if (x.o.r && !ids.has(x.o.r)) errors.push(`${x.reg}/${id}: r refers to unknown id '${x.o.r}'`);
  if (x.o.r && ids.get(x.o.r)?.reg !== x.reg) errors.push(`${x.reg}/${id}: r must point to a state in the same region`);
}
// states sharing a row must not overlap in time
const chain = id => { const seen = new Set(); while (ids.get(id)?.o.r && !seen.has(id)) { seen.add(id); id = ids.get(id).o.r; } return id; };
const rows = {};
for (const [id, x] of ids) (rows[chain(id)] ??= []).push([id, x]);
for (const list of Object.values(rows)) {
  list.sort((p, q) => (p[1].s ? num(p[1].s) : -1e9) - (q[1].s ? num(q[1].s) : -1e9));
  for (let i = 1; i < list.length; i++) {
    const [pid, p] = list[i - 1], [qid] = list[i];
    if (!p.e) errors.push(`${qid} continues the row of ${pid}, but ${pid} has no end date`);
    else if (list[i][1].s && num(list[i][1].s) < num(p.e) - 0.01) warnings.push(`${qid} starts before ${pid} ends on the same row`);
  }
}
// a link given both ways (A.t has B and B.f has A) on one date is drawn as a split from A, not a merge into B
for (const [id, x] of ids) for (const p of x.o.f || []) {
  const P = ids.get(p);
  if (P?.o.t?.includes(id) && P.e && x.s && Math.abs(num(P.e) - num(x.s)) < 0.01 && chain(p) !== chain(id))
    warnings.push(`${x.reg}/${id}: f has '${p}', which already merges into it (t) on the same date; drop one (a merge into an existing state belongs in t only)`);
}
// a link drawn where the other state's line isn't: split from a state that had already ended (or not yet begun), or a
// merge into one that had ended (or not yet begun). Tolerates up to LINK_GAP years, the slack of uncertain dates.
const LINK_GAP = 1;
const alive = (P, d) => (!P.s || num(P.s) <= d + LINK_GAP) && (!P.e || num(P.e) >= d - LINK_GAP);
const span = P => P.s ? `${P.s}–${P.e || 'today'}` : `until ${P.e}`;
for (const [id, x] of ids) {
  for (const p of x.o.f || []) { const P = ids.get(p); if (P && x.s && !alive(P, num(x.s))) warnings.push(`${x.reg}/${id}: starts ${x.s} from '${p}', which existed only ${span(P)}; its curve would start from no line`); }
  for (const p of x.o.t || []) { const P = ids.get(p); if (P && x.e && !alive(P, num(x.e))) warnings.push(`${x.reg}/${id}: ends ${x.e} into '${p}', which existed only ${span(P)}; its curve would end at no line`); }
}
const evIds = new Set();
for (const ev of EVENTS) {
  if (!/^[a-z0-9-]+$/.test(ev.id)) errors.push(`event ${ev.id}: id must be lower-case letters, digits, hyphens`);
  if (evIds.has(ev.id)) errors.push(`event ${ev.id}: duplicate id`);
  evIds.add(ev.id);
  for (const k of ['a', 'b']) if (ev[k] != null && !DATE.test(ev[k])) errors.push(`event ${ev.id}: bad date ${k} '${ev[k]}'`);
  for (const ref of ev.ids) if (!ids.has(ref)) errors.push(`event ${ev.id}: unknown state '${ref}'`);
}
for (const [id, o] of Object.entries(DISPLAY.states)) {
  if (!ids.has(id)) warnings.push(`display.js: states.${id} is not a state id`);
  for (const k of ['under', 'before', 'after']) if (typeof o[k] === 'string' && !ids.has(o[k])) warnings.push(`display.js: states.${id}.${k} '${o[k]}' is not a state id`);
}
for (const b of DISPLAY.bands) for (const k of ['from', 'to']) if (!DATE.test(b[k])) errors.push(`display.js: band '${b.label}' has a bad ${k} date`);

for (const w of warnings) console.warn('warning:', w);
for (const e of errors) console.error('error:', e);
console.log(`${ids.size} states, ${EVENTS.length} events: ${errors.length} errors, ${warnings.length} warnings`);
if (errors.length) process.exit(1);

// ---- places view (geo/): check ----
const gfiles = JSON.parse(read('geo/files.json')).map(f => 'geo/' + f);
const gctx = vm.createContext({});
for (const f of gfiles) vm.runInContext(read(f), gctx, { filename: f });
vm.runInContext('this.GEO = GEO;', gctx);
const { GEO } = gctx;
const gerr = [];
for (const [id, h] of Object.entries(GEO.holders)) {
  for (const [d] of h.n || []) if (d != null && !DATE.test(d)) gerr.push(`holder ${id}: bad name date '${d}'`);
  for (const [a, b, o] of h.v || []) { if (!GEO.holders[o]) gerr.push(`holder ${id}: unknown overlord '${o}'`); for (const d of [a, b]) if (d != null && !DATE.test(d)) gerr.push(`holder ${id}: bad vassal date '${d}'`); }
  if (h.grp && !GEO.holders[h.grp]) gerr.push(`holder ${id}: unknown group '${h.grp}'`);
  const st = typeof h.st === 'string' ? [[null, h.st]] : h.st || [];
  for (const [, s] of st) if (!ids.has(s)) gerr.push(`holder ${id}: st '${s}' is not a state id`);
}
const pids = new Set(), used = new Set();
for (const p of GEO.regions.flatMap(r => r.places)) {
  if (pids.has(p.id)) gerr.push(`${p.id}: place id used twice`); pids.add(p.id);
  let last = -Infinity;
  p.t.forEach(([d, hs], i) => {
    if (i > 0 && (d == null || !DATE.test(d))) gerr.push(`${p.id}: entry ${i} needs a date`);
    if (d && DATE.test(d)) { if (num(d) <= last) gerr.push(`${p.id}: entries out of order at ${d}`); last = num(d); }
    const list = typeof hs === 'string' ? [[hs, 1]] : hs;
    for (const [h, w, into] of list) {
      used.add(h); if (!GEO.holders[h]) gerr.push(`${p.id} ${d}: unknown holder '${h}'`); if (!(w > 0)) gerr.push(`${p.id} ${d}: share must be > 0`);
      if (into && !list.some(([x]) => x === into)) gerr.push(`${p.id} ${d}: '${h}' folds into '${into}', which is not in that entry`);
    }
    if (list.length > 1 && Math.abs(list.reduce((s, [, w]) => s + w, 0) - 1) > .02) gerr.push(`${p.id} ${d}: shares add up to ${list.reduce((s, [, w]) => s + w, 0).toFixed(2)}, not 1`);
  });
}
for (const e of gerr) console.error('error (geo):', e);
for (const id of Object.keys(GEO.holders)) if (!used.has(id) && !Object.values(GEO.holders).some(h => h.grp === id)) gerr.push(`holder ${id}: not used by any place`);
// breaks inside a row (a ruler's block jumping between back-to-back periods; see geoLayout), in both views, in a
// fresh context since the layout annotates the data
const lctx = vm.createContext({});
for (const f of [...gfiles, 'geo/layout.js']) vm.runInContext(read(f), lctx, { filename: f });
const gwarn = [];
for (const r of vm.runInContext('GEO', lctx).regions) for (const open of [new Set(), 'all']) {
  const L = vm.runInContext('geoLayout', lctx)({ ...vm.runInContext('GEO', lctx), startYear: r.start, places: r.places }, new Date().getFullYear(), open);
  for (const b of L.BREAKS) gwarn.push(`${r.id}/${b.p.id}: ${b.h.id} jumps to a lane that doesn't touch its last one at ${Math.floor(b.t)} (${open === 'all' ? 'detailed' : 'brief'} view); reorder the lanes`);
}
for (const w of gwarn) console.warn('warning (geo):', w);
console.log(`places view: ${GEO.regions.map(r => `${r.id} ${r.places.length}`).join(', ')} places, ${Object.keys(GEO.holders).length} rulers: ${gerr.length} errors, ${gwarn.length} breaks`);
if (gerr.length) process.exit(1);

// ---- build ----
if (!process.argv.includes('--check')) {
  const scripts = [...sources, ['app.js', read('app.js')]].map(([f, src]) => `<script>\n// ---- ${f} ----\n${src.trim()}\n</script>`).join('\n');
  writeFileSync(path.join(here, 'index.html'), `${read('head.html')}${scripts}\n</body>\n</html>\n`);
  console.log('wrote index.html');
  const gscripts = [...gfiles, 'geo/layout.js', 'geo/app.js'].map(f => `<script>\n// ---- ${f} ----\n${read(f).trim()}\n</script>`).join('\n');
  writeFileSync(path.join(here, 'geo.html'), `${read('geo/head.html')}${gscripts}\n</body>\n</html>\n`);
  console.log('wrote geo.html');
}
