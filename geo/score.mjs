// Score how badly the places view breaks rulers up, and search for a better row and lane order.
//   node geo/score.mjs                 score of geo/data.js as it is, with each ruler's split-off stacks
//   node geo/score.mjs --search [n]    anneal n steps (default 6000) over row order and lane order; prints the best
//                                      order found and the lane changes, to copy into geo/data.js by hand
//   node geo/score.mjs --seed 7        a different random start for --search
//   node geo/score.mjs --order a,b,c   score the rows in this order (place ids; unlisted rows follow)
//   node geo/score.mjs --lanes         keep the row order; try every lane order of each split segment, keep what helps
//   node geo/score.mjs --region af     score another region's rows (eu, me, af, sa, ea, am; default eu)
//   node geo/score.mjs --open a,b|all  score with these places expanded (default: all collapsed, as the page opens)
// Score: at each moment, a ruler shown as two or more separate stacks of rows costs the height of every stack but the
// tallest, for as long as it lasts, in row-years (see geoLayout in geo/layout.js). Lower is better. The report leaves
// out stacks costing under half a row-year. A break inside a row (a ruler whose lanes in two periods in a row don't
// touch, so it shows as two blocks) costs 50 more each, and is listed first.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ctx = vm.createContext({});
const files = [...JSON.parse(readFileSync(path.join(here, 'files.json'), 'utf8')), 'layout.js'];
vm.runInContext(files.map(f => readFileSync(path.join(here, f), 'utf8')).join('\n') + '\nthis.GEO = GEO; this.geoLayout = geoLayout;', ctx);
const { GEO, geoLayout } = ctx;
const NOW = new Date().getFullYear() + new Date().getMonth() / 12;
const args = process.argv.slice(2), arg = k => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };
// --region id: which region's rows (default the first, Europe)
const REG = GEO.regions.find(r => r.id === (arg('--region') || GEO.regions[0].id));
if (!REG) throw new Error('--region: unknown region; one of ' + GEO.regions.map(r => r.id).join(', '));
const ORIG = REG.places;

// a candidate: row order (indices into ORIG) and, per split segment 'row:k', the order of its lanes
const build = c => ({ ...GEO, startYear: REG.start, places: c.order.map(i => ({ ...ORIG[i], t: ORIG[i].t.map((e, k) => c.lanes[`${i}:${k}`] ? [e[0], c.lanes[`${i}:${k}`], e[2]] : e) })) });
const OPEN = arg('--open') === 'all' ? 'all' : new Set(arg('--open')?.split(',') || []);
const run = c => geoLayout(build(c), NOW, OPEN);
// --order id,id,...: score another row order (ids not listed keep their place after the listed ones)
const want = arg('--order')?.split(',').map(id => ORIG.findIndex(p => p.id === id.trim()));
if (want?.includes(-1)) throw new Error('--order: unknown place id');
const start = { order: want ? [...want, ...ORIG.map((_, i) => i).filter(i => !want.includes(i))] : ORIG.map((_, i) => i), lanes: {} };

function report(L) {
  console.log(`${REG.title}: score ${L.score} (${L.splits} split-off stacks)`);
  for (const b of L.BREAKS) console.log(`  break  ${b.h.id}: ${b.p.name} at ${Math.floor(b.t)} (its lanes before and after don't touch; costs 50)`);
  for (const sp of L.SPLITS) if (sp.cost >= .5)
    console.log(`  ${String(Math.round(sp.cost)).padStart(5)}  ${sp.h.id}: ${Math.floor(sp.a)}–${Math.floor(sp.b)} in ${sp.rows.map(r => L.P[r].name).join(', ')}`);
}

const base = run(start);
report(base);

const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(r => [x, ...r]));
function lanesOnly(c) {
  let bc = run(c).score;
  for (let pass = 0; pass < 3; pass++) {
    let better = false;
    c.order.forEach(i => ORIG[i].t.forEach((e, k) => {
      if (typeof e[1] === 'string') return;
      // every order for up to 5 lanes; for more (Germany has 10), every swap of two lanes from the current order
      const cur = c.lanes[i + ':' + k] || e[1];
      const cands = cur.length <= 5 ? perms(cur) : cur.flatMap((_, x) => cur.map((_, y) => { const q = [...cur]; [q[x], q[y]] = [q[y], q[x]]; return q; }));
      for (const pm of cands) {
        const tr = { order: c.order, lanes: { ...c.lanes, [`${i}:${k}`]: pm } }, sc = run(tr).score;
        if (sc < bc) { c = tr; bc = sc; better = true; }
      }
    }));
    if (!better) break;
  }
  return c;
}
function printLanes(c) {
  const ch = Object.entries(c.lanes).filter(([k, ln]) => { const [i, j] = k.split(':').map(Number); return ln.map(x => x[0]).join() !== ORIG[i].t[j][1].map(x => x[0]).join(); });
  if (ch.length) console.log('lane changes:');
  for (const [k, ln] of ch) { const [i, j] = k.split(':').map(Number); console.log(`  ${ORIG[i].id} ${ORIG[i].t[j][0] ?? 'start'}: ${JSON.stringify(ln)}`); }
}
if (args.includes('--lanes')) {
  const c = lanesOnly(start);
  console.log('\nwith the best lane orders:');
  report(run(c));
  printLanes(c);
}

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
    // simulated annealing: always take a better or equal order, a worse one now and then early on (temperature falls
    // from about 30 score points to almost 0), so the search can climb out of a local best
    const temp = 3000 * Math.pow(.001, s / steps);
    if (nc <= cc || rnd() < Math.exp((cc - nc) / temp)) { cur = nx; cc = nc; if (nc < bc) { best = nx; bc = nc; } }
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
  printLanes(best);
}
