// Fix breaks inside rows: choose each period's lane order so a ruler never jumps between back-to-back periods (one of
// its pieces ending as a new one starts that doesn't touch it; see BREAKS in geo/layout.js), changing as little as
// possible: a dynamic programme over each row's periods, where a break costs 1000 (300 in the brief view, for rows
// without h) and each change costs its number of swapped pairs, plus 6 for a new top or bottom lane (those join the
// neighbouring rows). Every order up to 6 lanes; for more, the current order, every swap and every single move, so run
// it again until it settles. Keep MINLANE below in step with geo/layout.js.
//   node geo/lanes.mjs <region>           print the changes
//   node geo/lanes.mjs <region> --apply   write them into the region's file
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const dir = path.dirname(fileURLToPath(import.meta.url)) + '/';
const ctx = vm.createContext({});
const files = [...JSON.parse(readFileSync(dir + 'files.json', 'utf8')), 'layout.js'];
vm.runInContext(files.map(f => readFileSync(dir + f, 'utf8')).join('\n') + '\nthis.GEO = GEO; this.geoLayout = geoLayout;', ctx);
const { GEO } = ctx;
const REG = GEO.regions.find(r => r.id === process.argv[2]);
const APPLY = process.argv.includes('--apply');
const EPS = 1e-6, MINLANE = .75;

function laneHeights(sh, H) {
  const runs = [];
  sh.forEach(([h, w], k) => { const r = runs[runs.length - 1]; if (r && sh[r[0]][0] === h) { r[1] = k; r[2] += w; } else runs.push([k, k, w]); });
  const F = Math.min(MINLANE, H / runs.length), small = new Set();
  for (let changed = true; changed;) {
    changed = false;
    const rest = H - small.size * F, tot = runs.reduce((s, r, i) => s + (small.has(i) ? 0 : r[2]), 0);
    runs.forEach((r, i) => { if (!small.has(i) && r[2] / tot * rest < F) { small.add(i); changed = true; } });
  }
  if (small.size === runs.length) small.clear();
  const rest = H - small.size * F, tot = runs.reduce((s, r, i) => s + (small.has(i) ? 0 : r[2]), 0), lh = [];
  runs.forEach((r, i) => { const rh = small.has(i) ? F : r[2] / tot * rest; for (let k = r[0]; k <= r[1]; k++) lh[k] = r[2] ? rh * sh[k][1] / r[2] : rh / (r[1] - r[0] + 1); });
  return lh;
}
const runsOf = (list, H, prop) => {
  const tot = list.reduce((s, x) => s + x[1], 0), sh = list.map(x => [x[0], x[1] / tot]);
  const lh = prop ? sh.map(x => x[1] * H) : laneHeights(sh, H);
  const out = []; let y = 0;
  sh.forEach(([id], j) => { const z = y + lh[j], q = out[out.length - 1]; if (q && q.id === id) q.y1 = z; else out.push({ id, y0: y, y1: z }); y = z; });
  return out;
};
const ov = (r, s) => r.y0 < s.y1 - EPS && s.y0 < r.y1 - EPS;
function breaks(A, B) {
  let n = 0;
  for (const id of new Set(A.map(r => r.id))) {
    const a = A.filter(r => r.id === id), b = B.filter(r => r.id === id);
    if (a.some(r => !b.some(q => ov(r, q))) && b.some(q => !a.some(r => ov(r, q)))) n++;
  }
  return n;
}
const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(r => [x, ...r]));
const kendall = (p, q) => { const pos = new Map(q.map((x, i) => [x, i])); let d = 0; for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (pos.get(p[i]) > pos.get(p[j])) d++; return d; };

let changes = 0, before = 0, after = 0;
const edits = [];
for (const p of REG.places) {
  const ents = p.t.map(e => typeof e[1] === 'string' ? [[e[1], 1]] : e[1]);
  if (!ents.some(l => l.length > 1)) continue;
  const lanes = Math.max(...ents.map(l => l.length)), H = Math.max(p.h || 1, lanes);
  const dx = p.h > 1; // rows with h are collapsed some other way in the brief view: only the detail counts here
  // candidates per entry: lane orders (index lists into the entry); every order up to 6 lanes, else the current one
  // and every swap of two
  const cand = ents.map(l => {
    const idx = l.map((_, i) => i);
    const moves = [...idx.flatMap(a => idx.filter(b => b > a).map(b => { const q = [...idx]; [q[a], q[b]] = [q[b], q[a]]; return q; })), ...idx.flatMap(a => idx.filter(b => b !== a).map(b => { const q = [...idx]; const [x] = q.splice(a, 1); q.splice(b, 0, x); return q; }))];
    const seen = new Set(), cs = (l.length <= 6 ? perms(idx) : [idx, ...moves]).filter(o => { const k = o.join(); if (seen.has(k)) return false; seen.add(k); return true; });
    return cs.map(o => {
      const list = o.map(i => l[i]), ids = list.map(x => x[0]), orig = l.map(x => x[0]);
      const node = kendall(ids, orig) + (ids[0] !== orig[0] ? 6 : 0) + (ids[ids.length - 1] !== orig[orig.length - 1] ? 6 : 0);
      return { o, list, node, ex: runsOf(list, H, false), br: runsOf(list, 1, true) };
    });
  });
  const tcost = (a, b) => 1000 * breaks(a.ex, b.ex) + (dx ? 0 : 300 * breaks(a.br, b.br));
  // DP over the entries
  let best = cand[0].map(c => ({ cost: c.node, prev: null, c }));
  const trail = [best];
  for (let k = 1; k < cand.length; k++) {
    best = cand[k].map(c => {
      let m = null;
      for (const s of trail[k - 1]) { const v = s.cost + tcost(s.c, c) + c.node; if (!m || v < m.cost) m = { cost: v, prev: s, c }; }
      return m;
    });
    trail.push(best);
  }
  let end = best.reduce((a, b) => (b.cost < a.cost ? b : a));
  const pick = []; for (let s = end; s; s = s.prev) pick.unshift(s.c);
  const orig = cand.map(cs => cs[0]);
  let b0 = 0, b1 = 0;
  for (let k = 1; k < cand.length; k++) { b0 += breaks(orig[k - 1].ex, orig[k].ex); b1 += breaks(pick[k - 1].ex, pick[k].ex); }
  before += b0; after += b1;
  pick.forEach((c, k) => {
    if (c.o.every((x, i) => x === i)) return;
    changes++;
    edits.push({ pid: p.id, d: p.t[k][0], o: c.o });
    console.log(`  ${p.id} ${p.t[k][0] ?? 'start'}: ${ents[k].map(x => x[0]).join(',')} -> ${c.list.map(x => x[0]).join(',')}`);
  });
  if (b0 || b1) console.log(`${p.id}: detail breaks ${b0} -> ${b1}`);
}
console.log(`${REG.id}: ${changes} lane changes; detail breaks ${before} -> ${after}`);

if (APPLY && edits.length) {
  // rewrite the lane lists in the region's file: find the place, then the entry by its date, and reorder its items
  const file = dir + (REG.id === 'eu' ? 'data.js' : REG.id + '.js');
  let src = readFileSync(file, 'utf8');
  for (const e of edits) {
    const ps = src.indexOf(`id: '${e.pid}'`); if (ps < 0) throw new Error('place ' + e.pid);
    const key = e.d == null ? '[null, [[' : `['${e.d}', [[`;
    const es = src.indexOf(key, ps); if (es < 0) throw new Error(`entry ${e.pid} ${e.d}`);
    const ls = es + key.length - 2;
    let depth = 0, le = ls;
    for (; le < src.length; le++) { if (src[le] === '[') depth++; else if (src[le] === ']') { depth--; if (!depth) break; } }
    const inner = src.slice(ls + 1, le), items = inner.match(/\['[^']+'[^\]]*\]/g);
    if (e.o.length !== items.length) throw new Error(`mismatched lanes ${e.pid} ${e.d}`);
    src = src.slice(0, ls) + '[' + e.o.map(i => items[i]).join(', ') + ']' + src.slice(le + 1);
  }
  writeFileSync(file, src);
  console.log('applied to ' + file);
}
