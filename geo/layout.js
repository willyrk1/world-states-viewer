// Places view layout, shared by geo/app.js (drawing) and geo/score.mjs (scoring and searching row orders).
// geoLayout(GEO, NOW) prepares the rulers and places, cuts time into columns, joins touching pieces into blocks and
// components, and scores how badly rulers are broken up at each moment.
function geoLayout(GEO, NOW) {
  const T0 = GEO.startYear, EPS = 1e-6;
  const D = s => { if (!s) return null; const [y, m = 1, d = 1] = String(s).split('-').map(Number); return y + ((m - 1) * 30.44 + (d - 1)) / 365.25; };

  // ---------- model ----------
  // H: holder id -> holder, with nm = [[t, name, short]], vr = [[a, b, overlord]]. P: places, each with seg = [{a, b, hs: [[id, w]], note, s}].
  const H = GEO.holders, P = GEO.places;
  for (const [id, h] of Object.entries(H)) {
    h.id = id;
    h.nm = (h.n || [[null, h.name]]).map(([d, n, sh]) => [d ? D(d) : -Infinity, n, sh]);
    h.vr = (h.v || []).map(([a, b, o]) => [a ? D(a) : -Infinity, b ? D(b) : Infinity, o]);
    h.stl = typeof h.st === 'string' ? [[-Infinity, h.st]] : (h.st || []).map(([d, s]) => [d ? D(d) : -Infinity, s]);
  }
  const pick = (list, t) => { let r = list[0]; for (const x of list) if (t >= x[0] - EPS) r = x; return r; };
  const nameAt = (h, t) => pick(h.nm, t)[1];
  const ofAt = (h, t) => { for (const [a, b, o] of h.vr) if (t >= a - EPS && t < b - EPS) return o; return null; };
  const stAt = (h, t) => h.stl.length ? pick(h.stl, t)[1] : null;
  // A place is 1 row tall unless it sets h. In a taller place each lane gets at least MINLANE rows and the rest of the
  // height by share, so small states (Saxony in Germany) stay visible; lh holds the lane heights, hs the shares.
  const MINLANE = .4;
  let PH = 0;
  P.forEach((p, i) => {
    p.i = i; p.h = p.h || 1; p.y = PH; PH += p.h;
    p.seg = p.t.map(([d, hs, note], k) => {
      const list = typeof hs === 'string' ? [[hs, 1]] : hs, tot = list.reduce((s, [, w]) => s + w, 0);
      const sh = list.map(([h, w]) => [h, w / tot]), free = p.h - sh.length * MINLANE;
      const lh = p.h === 1 || free < 0 ? sh.map(([, w]) => w * p.h) : sh.map(([, w]) => MINLANE + w * free);
      return { a: d ? Math.max(D(d), T0) : T0, s: d, hs: sh, lh, note: note || '', k };
    });
    p.seg.forEach((g, k) => { g.b = k < p.seg.length - 1 ? p.seg[k + 1].a : NOW; g.e = p.seg[k + 1]?.s ?? null; });
  });
  const segAt = (p, t) => { for (const g of p.seg) if (t < g.b) return g; return p.seg[p.seg.length - 1]; };

  // ---------- columns & blocks ----------
  // Cut time at every date where anything changes. In each column, each row's lanes stack into pieces (y in row units);
  // neighbouring pieces with the same ruler, name and overlord merge into runs. Runs that continue unchanged into the next
  // column extend one block; touching blocks with the same key form a component, which gets one label.
  const bp = new Set([T0, NOW]);
  for (const p of P) for (const g of p.seg) bp.add(g.a);
  for (const h of Object.values(H)) { for (const [t] of h.nm) bp.add(t); for (const [a, b] of h.vr) { bp.add(a); bp.add(b); } }
  const BP = [...bp].filter(t => t >= T0 - EPS && t <= NOW + EPS).sort((a, b) => a - b).filter((t, i, a) => i === 0 || t - a[i - 1] > EPS);
  const COLS = [];
  for (let k = 0; k < BP.length - 1; k++) {
    const a = BP[k], b = BP[k + 1], tm = (a + b) / 2, runs = [];
    for (const p of P) {
      const g = segAt(p, tm);
      let y = p.y;
      for (const [k, [hid]] of g.hs.entries()) {
        const w = g.lh[k];
        const h = H[hid], of = ofAt(h, tm), key = `${hid}|${nameAt(h, tm)}|${of || ''}`;
        const last = runs[runs.length - 1];
        if (last && last.key === key && Math.abs(last.y1 - y) < EPS) last.y1 = y + w;
        else runs.push({ y0: y, y1: y + w, h, of, key, name: nameAt(h, tm), short: pick(h.nm, tm)[2] });
        y += w;
      }
    }
    COLS.push({ a, b, runs });
  }
  const BLK = [];
  const uf = () => { const par = []; const find = i => par[i] === i ? i : (par[i] = find(par[i])); return { par, find, join: (i, j) => { par[find(i)] = find(j); } }; };
  const byKey = uf();
  {
    let prev = [];
    for (const c of COLS) {
      for (const r of c.runs) {
        const q = prev.find(s => s.key === r.key && Math.abs(s.y0 - r.y0) < EPS && Math.abs(s.y1 - r.y1) < EPS);
        if (q) { r.blk = q.blk; BLK[q.blk].b = c.b; }
        else {
          r.blk = BLK.length; byKey.par.push(BLK.length);
          BLK.push({ a: c.a, b: c.b, y0: r.y0, y1: r.y1, h: r.h, of: r.of, key: r.key, name: r.name, short: r.short });
        }
        for (const s of prev) if (s.key === r.key && s.y0 < r.y1 - EPS && r.y0 < s.y1 - EPS) byKey.join(s.blk, r.blk);
      }
      prev = c.runs;
    }
    BLK.forEach((b, i) => { b.comp = byKey.find(i); });
  }
  const COMPS = {};
  for (const b of BLK) (COMPS[b.comp] ??= []).push(b);

  // ---------- score ----------
  // At each moment, a ruler that shows as two or more separate stacks of rows is broken up there: every stack but the
  // tallest costs its height (in rows) for as long as it lasts, in row-years. So a late bridge (Bosnia reaching the
  // Habsburg block only through Montenegro's 1916–18 occupation) doesn't hide the decades it looks detached, and a
  // ruler that is gone and comes back (Yugoslavia before and after WWII) costs nothing. Name and status changes don't
  // split a ruler. SPLITS lists the split-off stacks, joined across columns where they continue, costliest first.
  let score = 0;
  const open = {}, SPLITS = [];
  COLS.forEach(c => {
    const stacks = {};
    for (const r of c.runs) {
      const g = stacks[r.h.id] ??= [], top = g[g.length - 1];
      if (top && Math.abs(top.y1 - r.y0) < EPS) top.y1 = r.y1; else g.push({ y0: r.y0, y1: r.y1 });
    }
    const seen = new Set();
    for (const [id, g] of Object.entries(stacks)) {
      if (g.length < 2) continue;
      g.sort((p, q) => (q.y1 - q.y0) - (p.y1 - p.y0));
      for (const st of g.slice(1)) {
        const cost = (st.y1 - st.y0) * (c.b - c.a), k = `${id}|${st.y0.toFixed(4)}|${st.y1.toFixed(4)}`;
        score += cost; seen.add(k);
        const sp = open[k];
        if (sp && Math.abs(sp.b - c.a) < EPS) { sp.b = c.b; sp.cost += cost; }
        else SPLITS.push(open[k] = { h: H[id], a: c.a, b: c.b, y0: st.y0, y1: st.y1, cost });
      }
    }
    for (const k of Object.keys(open)) if (!seen.has(k)) delete open[k];
  });
  for (const sp of SPLITS) sp.rows = P.filter(p => p.y < sp.y1 - EPS && p.y + p.h > sp.y0 + EPS).map(p => p.i);
  SPLITS.sort((p, q) => q.cost - p.cost);
  return { H, P, PH, T0, D, pick, nameAt, ofAt, stAt, segAt, COLS, BLK, COMPS, SPLITS, score: Math.round(score), splits: SPLITS.length };
}
