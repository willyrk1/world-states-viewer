// Places view layout, shared by geo/app.js (drawing) and geo/score.mjs (scoring and searching row orders).
// geoLayout(GEO, NOW) prepares the rulers and places, cuts time into columns, joins touching pieces into blocks and
// components, and scores how badly rulers are broken up.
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
  P.forEach((p, i) => {
    p.i = i;
    p.seg = p.t.map(([d, hs, note], k) => {
      const list = typeof hs === 'string' ? [[hs, 1]] : hs, tot = list.reduce((s, [, w]) => s + w, 0);
      return { a: d ? Math.max(D(d), T0) : T0, s: d, hs: list.map(([h, w]) => [h, w / tot]), note: note || '', k };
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
      let y = p.i;
      for (const [hid, w] of g.hs) {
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
  const byKey = uf(), byHolder = uf();
  {
    let prev = [];
    for (const c of COLS) {
      c.runs.forEach((r, j) => {
        const q = prev.find(s => s.key === r.key && Math.abs(s.y0 - r.y0) < EPS && Math.abs(s.y1 - r.y1) < EPS);
        if (q) { r.blk = q.blk; BLK[q.blk].b = c.b; }
        else {
          r.blk = BLK.length; byKey.par.push(BLK.length); byHolder.par.push(BLK.length);
          BLK.push({ a: c.a, b: c.b, y0: r.y0, y1: r.y1, h: r.h, of: r.of, key: r.key, name: r.name, short: r.short });
        }
        for (const s of prev) if (s.h === r.h && s.y0 < r.y1 - EPS && r.y0 < s.y1 - EPS) { byHolder.join(s.blk, r.blk); if (s.key === r.key) byKey.join(s.blk, r.blk); }
        const up = c.runs[j - 1];
        if (up && up.h === r.h && Math.abs(up.y1 - r.y0) < EPS) byHolder.join(up.blk, r.blk);
      });
      prev = c.runs;
    }
    BLK.forEach((b, i) => { b.comp = byKey.find(i); b.piece = byHolder.find(i); });
  }
  const COMPS = {};
  for (const b of BLK) (COMPS[b.comp] ??= []).push(b);

  // ---------- score ----------
  // A ruler's land breaks into pieces where its blocks don't touch (name and status changes don't count). Every piece
  // but the largest costs its area in row-years, so splitting off a big piece costs a lot and a sliver almost nothing.
  const pieces = {};
  for (const b of BLK) {
    const k = b.piece, area = (b.b - b.a) * (b.y1 - b.y0);
    const pc = pieces[k] ??= { h: b.h, area: 0, a: b.a, b: b.b, rows: new Set() };
    pc.area += area; pc.a = Math.min(pc.a, b.a); pc.b = Math.max(pc.b, b.b);
    for (let r = Math.floor(b.y0 + EPS); r < b.y1 - EPS; r++) pc.rows.add(r);
  }
  // Only pieces that exist at the same time count: Yugoslavia before and after its WWII occupation is two pieces that
  // no row order could join. So a ruler's pieces are grouped into runs of overlapping time, and each group is scored.
  const perHolder = {};
  for (const pc of Object.values(pieces)) (perHolder[pc.h.id] ??= []).push(pc);
  let score = 0, splits = 0;
  for (const list of Object.values(perHolder)) {
    list.sort((p, q) => p.a - q.a);
    const groups = [];
    for (const pc of list) { const g = groups[groups.length - 1]; if (g && pc.a < g.b - EPS) { g.list.push(pc); g.b = Math.max(g.b, pc.b); } else groups.push({ b: pc.b, list: [pc] }); }
    for (const g of groups) {
      g.list.sort((p, q) => q.area - p.area);
      for (const pc of g.list.slice(1)) { pc.split = true; score += pc.area; splits++; }
    }
  }
  return { H, P, T0, D, pick, nameAt, ofAt, stAt, segAt, COLS, BLK, COMPS, perHolder, score: Math.round(score), splits };
}
