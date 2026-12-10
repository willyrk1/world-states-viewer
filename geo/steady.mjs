// Steady lanes: within each run of consecutive split periods of a row (rows without h), give every period the run's
// largest lane count by letting a ruler fill several neighbouring lanes, placed to match the periods before and after.
// node geo/steady.mjs [--dry] (--dry lists the runs it would change). Run it after adding or editing rows with lanes.
import fs from 'fs';
const dir = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const dry = process.argv.includes('--dry');
const files = JSON.parse(fs.readFileSync(dir + 'files.json', 'utf8'));
global.window = global;
let src = ''; for (const f of files) src += fs.readFileSync(dir + f, 'utf8') + '\n';
const GEO = (0, eval)(src + ';GEO');

// compositions of K into m positive parts
function comps(K, m) {
  if (m === 1) return [[K]];
  const out = [];
  for (let a = 1; a <= K - m + 1; a++) for (const r of comps(K - a, m - 1)) out.push([a, ...r]);
  return out;
}
const slotsOf = (lanes, c) => lanes.flatMap(([h], j) => Array(c[j]).fill(h));

function steadyRun(run) { // run: array of lane lists [[id, share], ...]; returns new lane lists
  const K = Math.max(...run.map(l => l.length));
  const opts = run.map(l => comps(K, l.length));
  // start: split the biggest lanes
  let pick = run.map((l, i) => {
    let best, bc = Infinity;
    for (const c of opts[i]) { const e = c.reduce((s, x, j) => s + Math.abs(x / K - l[j][1]), 0); if (e < bc) { bc = e; best = c; } }
    return best;
  });
  for (let it = 0; it < 6; it++) for (let i = 0; i < run.length; i++) {
    const nb = [i > 0 && slotsOf(run[i - 1], pick[i - 1]), i < run.length - 1 && slotsOf(run[i + 1], pick[i + 1])].filter(Boolean);
    let best, bc = -Infinity;
    for (const c of opts[i]) {
      const sl = slotsOf(run[i], c);
      const match = nb.reduce((s, o) => s + sl.filter((h, k) => h === o[k]).length, 0);
      const e = c.reduce((s, x, j) => s + Math.abs(x / K - run[i][j][1]), 0);
      const sc = match * 10 - e;
      if (sc > bc) { bc = sc; best = c; }
    }
    pick[i] = best;
  }
  return run.map((l, i) => l.flatMap(([h, w], j) => Array(pick[i][j]).fill([h, +(w / pick[i][j]).toFixed(3)])));
}

const fmt = l => '[' + l.map(([h, w]) => `['${h}', ${String(w).replace(/^0\./, '.')}]`).join(', ') + ']';
const changes = {}; // file -> [[placeId, date|null, newList]]
for (const r of GEO.regions) {
  const file = r.id === 'eu' ? 'data.js' : `${r.id}.js`;
  for (const p of r.places) {
    if (p.h) continue;
    let i = 0;
    while (i < p.t.length) {
      if (typeof p.t[i][1] === 'string') { i++; continue; }
      let j = i; while (j < p.t.length && typeof p.t[j][1] !== 'string') j++;
      const run = p.t.slice(i, j).map(e => e[1]);
      if (new Set(run.map(l => l.length)).size > 1) {
        const out = steadyRun(run);
        out.forEach((l, k) => { if (l.length !== run[k].length) (changes[file] ||= []).push([p.id, p.t[i + k][0], l]); });
        console.log(r.id, p.id, run.map(l => l.length).join(' '), '->', out[0].length);
      }
      i = j;
    }
  }
}
if (dry) process.exit();
for (const [file, list] of Object.entries(changes)) {
  let s = fs.readFileSync(dir + file, 'utf8');
  const ind = file === 'data.js' ? '    ' : '  ';
  for (const [id, d, l] of list) {
    const a0 = s.indexOf(`${ind}{ id: '${id}'`); if (a0 < 0) throw new Error('no ' + id);
    const rowEnd = s.indexOf(`\n${ind}] },`, a0);
    const key = d === null ? `${ind}  [null, [[` : `${ind}  ['${d}', [[`;
    const a = s.indexOf(key, a0); if (a < 0 || a > rowEnd) throw new Error(`${id} ${d} not found`);
    const b = a + key.length - 2, e = s.indexOf(']]', b) + 2;
    s = s.slice(0, b) + fmt(l) + s.slice(e);
  }
  fs.writeFileSync(dir + file, s);
  console.log(file, list.length, 'entries');
}
