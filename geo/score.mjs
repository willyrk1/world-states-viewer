// Score how badly the places view breaks rulers up, and search for a better row and lane order.
//   node geo/score.mjs                 score of geo/data.js as it is, with each ruler's split-off pieces
//   node geo/score.mjs --search [n]    hill-climb n steps (default 6000) over row order and lane order; prints the best
//                                      order found and the lane changes, to copy into geo/data.js by hand
//   node geo/score.mjs --seed 7        a different random start for --search
//   node geo/score.mjs --order a,b,c   score the rows in this order (place ids; unlisted rows follow)
// Score: a ruler's land breaks into pieces where its blocks don't touch; among pieces that exist at the same time, every
// piece but the largest costs its area in row-years (see geoLayout in geo/layout.js). Lower is better.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ctx = vm.createContext({});
vm.runInContext(readFileSync(path.join(here, 'data.js'), 'utf8') + readFileSync(path.join(here, 'layout.js'), 'utf8') + '\nthis.GEO = GEO; this.geoLayout = geoLayout;', ctx);
const { GEO, geoLayout } = ctx;
const NOW = new Date().getFullYear() + new Date().getMonth() / 12;
const args = process.argv.slice(2), arg = k => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
const ORIG = GEO.places;

// a candidate: row order (indices into ORIG) and, per split segment 'row:k', the order of its lanes
const build = c => ({ ...GEO, places: c.order.map(i => ({ ...ORIG[i], t: ORIG[i].t.map((e, k) => c.lanes[`${i}:${k}`] ? [e[0], c.lanes[`${i}:${k}`], e[2]] : e) })) });
const run = c => geoLayout(build(c), NOW);
// --order id,id,...: score another row order (ids not listed keep their place after the listed ones)
const want = arg('--order')?.split(',').map(id => ORIG.findIndex(p => p.id === id.trim()));
if (want?.includes(-1)) throw new Error('--order: unknown place id');
const start = { order: want ? [...want, ...ORIG.map((_, i) => i).filter(i => !want.includes(i))] : ORIG.map((_, i) => i), lanes: {} };

function report(L) {
  console.log(`score ${L.score} (${L.splits} split-off pieces)`);
  const rows = [];
  for (const [id, list] of Object.entries(L.perHolder)) for (const pc of list.filter(pc => pc.split)) rows.push([Math.round(pc.area), `${id}: ${Math.floor(pc.a)}–${Math.floor(pc.b)} in ${[...pc.rows].map(r => L.P[r].name).join(', ')}`]);
  rows.sort((a, b) => b[0] - a[0]);
  for (const [a, s] of rows) console.log(`  ${String(a).padStart(5)}  ${s}`);
}

const base = run(start);
report(base);

if (args.includes('--search')) {
  const steps = Number(arg('--search')) || 6000;
  let seed = Number(arg('--seed')) || 1;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const ri = n => Math.floor(rnd() * n);
  const splits = [];
  ORIG.forEach((p, i) => p.t.forEach((e, k) => { if (typeof e[1] !== 'string') splits.push([i, k]); }));
  // tie-break: stay close to the hand-made order, so the search doesn't shuffle rows for nothing
  const drift = c => c.order.reduce((s, r, pos) => s + Math.abs(r - pos), 0);
  const cost = c => run(c).score * 100 + drift(c);
  let cur = start, cc = cost(cur), best = cur, bc = cc;
  for (let s = 0; s < steps; s++) {
    const nx = { order: [...cur.order], lanes: { ...cur.lanes } };
    if (rnd() < .5 || !splits.length) {
      const from = ri(nx.order.length), to = ri(nx.order.length), [r] = nx.order.splice(from, 1);
      nx.order.splice(to, 0, r);
    } else {
      const [i, k] = splits[ri(splits.length)], key = `${i}:${k}`;
      const ln = [...(nx.lanes[key] || ORIG[i].t[k][1])], a = ri(ln.length), b = ri(ln.length);
      [ln[a], ln[b]] = [ln[b], ln[a]]; nx.lanes[key] = ln;
    }
    const nc = cost(nx);
    if (nc <= cc) { cur = nx; cc = nc; if (nc < bc) { best = nx; bc = nc; } }
  }
  // undo lane swaps that don't help (the search accepts equal moves, so it collects some that change nothing)
  for (const k of Object.keys(best.lanes)) {
    const tr = { order: best.order, lanes: { ...best.lanes } }; delete tr.lanes[k];
    if (cost(tr) <= bc) { best = tr; bc = cost(tr); }
  }
  console.log(`\nbest found after ${steps} steps:`);
  const L = run(best);
  report(L);
  console.log('\nrow order:\n  ' + best.order.map(i => ORIG[i].id).join(', '));
  const ch = Object.entries(best.lanes).filter(([k, ln]) => { const [i, j] = k.split(':').map(Number); return ln.map(x => x[0]).join() !== ORIG[i].t[j][1].map(x => x[0]).join(); });
  if (ch.length) console.log('lane changes:');
  for (const [k, ln] of ch) { const [i, j] = k.split(':').map(Number); console.log(`  ${ORIG[i].id} ${ORIG[i].t[j][0] ?? 'start'}: ${JSON.stringify(ln)}`); }
}
