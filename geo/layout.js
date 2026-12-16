// Places view layout, shared by geo/app.js (drawing) and geo/score.mjs (scoring and searching row orders).
// geoLayout(GEO, NOW, open) prepares the rulers and the rows of GEO.places (one region's: callers pass { ...GEO, places }), cuts
// time into columns, joins touching pieces into blocks and components, and scores how badly rulers are broken up at each moment.
// open: a Set of place ids to show expanded (or 'all'); every other expandable place is shown in one row.
function geoLayout(GEO, NOW, open = new Set()) {
  // dates as in the states view: '-753-04-21' is 21 April 753 BC, and 1 BC sits at 0 on the number line (there is no year 0)
  const T0 = GEO.startYear < 0 ? GEO.startYear + 1 : GEO.startYear, EPS = 1e-6;
  const D = s => { if (!s) return null; s = String(s); const bc = s[0] === '-', [y, m = 1, d = 1] = (bc ? s.slice(1) : s).split('-').map(Number); return (bc ? 1 - y : y) + ((m - 1) * 30.44 + (d - 1)) / 365.25; };

  // ---------- model ----------
  // H: holder id -> holder, with nm = [[t, name, short, tiny]], vr = [[a, b, overlord]]. P: places, each with seg = [{a, b, hs: [[id, w]], note, s}].
  const H = GEO.holders, P = GEO.places;
  for (const [id, h] of Object.entries(H)) {
    h.id = id;
    // short labels: a name's own short (and tiny) forms; the ruler's short only for names without one, so Napoleon's
    // Kingdom of Italy never falls back to "Cisalpine"
    h.nm = (h.n || [[null, h.name]]).map(([d, n, sh, ti]) => [d ? D(d) : -Infinity, n, sh ?? h.short, ti]);
    h.vr = (h.v || []).map(([a, b, o]) => [a ? D(a) : -Infinity, b ? D(b) : Infinity, o]);
    h.stl = typeof h.st === 'string' ? [[-Infinity, h.st]] : (h.st || []).map(([d, s]) => [d ? D(d) : -Infinity, s]);
  }
  const pick = (list, t) => { let r = list[0]; for (const x of list) if (t >= x[0] - EPS) r = x; return r; };
  const nameAt = (h, t) => pick(h.nm, t)[1];
  const ofAt = (h, t) => { for (const [a, b, o] of h.vr) if (t >= a - EPS && t < b - EPS) return o; return null; };
  const stAt = (h, t) => h.stl.length ? pick(h.stl, t)[1] : null;
  // ---------- collapsing ----------
  // A place with h > 1 is stored in detail (Germany's states as lanes) and shown that way only when expanded. Collapsed,
  // it is one row, worked out from the detail: each lane's ruler is replaced by its group (h.grp: Bavaria and Saxony by
  // "German states"), touching lanes with the same ruler merge, and while a lane holds less than CMIN of the land it merges into a
  // neighbouring lane: the lane it names as its third value ([id, share, into]) if any, else the one that is its overlord or its vassal (or shares its overlord) if any, else the bigger one.
  // Periods that come out the same merge too, with their notes joined. A place's own c (a full timeline) overrides this.
  const CMIN = .15;
  const related = (a, b, t) => { const oa = ofAt(H[a], t), ob = ofAt(H[b], t); return oa === b || ob === a || (oa && oa === ob); };
  function collapse(t) {
    const out = [];
    for (const [d, hs, note] of t) {
      const at = d ? D(d) : T0, m = [];
      for (const [id, w, into] of typeof hs === 'string' ? [[hs, 1]] : hs) {
        const g = H[id].grp || id, e = m[m.length - 1]?.[0] === g ? m[m.length - 1] : null; // merge touching lanes only
        if (e) e[1] += w; else m.push([g, w, into && (H[into].grp || into)]);
      }
      while (m.length > 1) {
        for (let j = m.length - 1; j > 0; j--) if (m[j][0] === m[j - 1][0]) { m[j - 1][1] += m[j][1]; m.splice(j, 1); } // a fold can leave two touching lanes of one ruler
        if (m.length < 2) break;
        let k = 0; m.forEach((x, j) => { if (x[1] < m[k][1]) k = j; });
        if (m[k][1] >= CMIN) break;
        const nb = [k - 1, k + 1].filter(j => j >= 0 && j < m.length);
        const to = m.findIndex(x => x[0] === m[k][2]) >= 0 ? m.findIndex(x => x[0] === m[k][2]) : nb.find(j => related(m[k][0], m[j][0], at)) ?? nb.reduce((p, q) => (m[q][1] > m[p][1] ? q : p));
        m[to][1] += m[k][1]; m.splice(k, 1);
      }
      m.forEach(x => x.length = 2);
      const hs1 = m.length === 1 ? m[0][0] : m, last = out[out.length - 1];
      const same = last && (typeof hs1 === 'string' ? last[1] === hs1 : typeof last[1] !== 'string' && last[1].length === m.length && last[1].every(([id, w], j) => id === m[j][0] && Math.abs(w - m[j][1]) < .02));
      if (same) { if (note) last[2] = last[2] ? last[2] + ' ' + note : note; }
      else out.push([d, hs1, note || '']);
    }
    return out;
  }

  // Expandable places: one with h > 1 (dx) is stored in detail and collapsed to one row by collapse(); one without h but
  // with lanes somewhere (Romania, Cyprus) is drawn the same in both views. Expanded, a place is at least one row per
  // lane at its busiest (h raises that), and lanes are sized by share, except that a ruler's lanes (neighbouring lanes
  // with the same ruler count as one) get at least MINLANE rows, room for a label at the zoom the page opens with
  // (18px rows; a label needs 13px); the rest share what is left by share. So keep tiny toeholds out of the data (a
  // note instead): each would be drawn label-sized, far above its share. So a boundary moves only when a share changes or a
  // small ruler comes or goes, and a ruler listed in several lanes is drawn as if listed once.
  // lh holds the lane heights, hs the shares.
  const MINLANE = .75;
  function laneHeights(sh, H) {
    const runs = []; // [first lane, last lane, share]
    sh.forEach(([h, w], k) => { const r = runs[runs.length - 1]; if (r && sh[r[0]][0] === h) { r[1] = k; r[2] += w; } else runs.push([k, k, w]); });
    const F = Math.min(MINLANE, H / runs.length), small = new Set();
    for (let changed = true; changed;) {
      changed = false;
      const rest = H - small.size * F, tot = runs.reduce((s, r, i) => s + (small.has(i) ? 0 : r[2]), 0);
      runs.forEach((r, i) => { if (!small.has(i) && r[2] / tot * rest < F) { small.add(i); changed = true; } });
    }
    if (small.size === runs.length) small.clear(); // all about equal and small: plain shares
    const rest = H - small.size * F, tot = runs.reduce((s, r, i) => s + (small.has(i) ? 0 : r[2]), 0), lh = [];
    runs.forEach((r, i) => { const rh = small.has(i) ? F : r[2] / tot * rest; for (let k = r[0]; k <= r[1]; k++) lh[k] = r[2] ? rh * sh[k][1] / r[2] : rh / (r[1] - r[0] + 1); });
    return lh;
  }
  let PH = 0;
  P.forEach((p, i) => {
    if (p.hx == null) {
      const lanes = Math.max(...p.t.map(e => typeof e[1] === 'string' ? 1 : e[1].length));
      p.dx = p.h > 1; p.hx = lanes > 1 ? Math.max(p.h || 1, lanes) : 1;
    }
    p.x = p.hx > 1;
    const ex = !p.x || open === 'all' || open.has(p.id);
    p.open = p.x && ex; p.i = i; p.h = ex ? p.hx : 1; p.y = PH; PH += p.h;
    p.seg = (ex || !p.dx ? p.t : p.c || collapse(p.t)).map(([d, hs, note], k) => {
      const list = typeof hs === 'string' ? [[hs, 1]] : hs.map(([h, w]) => [h, w]), tot = list.reduce((s, [, w]) => s + w, 0);
      const sh = list.map(([h, w]) => [h, w / tot]);
      const lh = p.h === 1 ? sh.map(([, w]) => w * p.h) : laneHeights(sh, p.h);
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
  // only the rulers this region's rows use: the other regions' name changes would cut columns for nothing
  const used = new Set(P.flatMap(p => p.seg.flatMap(g => g.hs.map(x => x[0]))));
  for (const id of used) { const h = H[id]; for (const [t] of h.nm) bp.add(t); for (const [a, b] of h.vr) { bp.add(a); bp.add(b); } }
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
        else runs.push({ y0: y, y1: y + w, h, of, key, name: nameAt(h, tm), short: pick(h.nm, tm)[2], tiny: pick(h.nm, tm)[3] });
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
          BLK.push({ a: c.a, b: c.b, y0: r.y0, y1: r.y1, h: r.h, of: r.of, key: r.key, name: r.name, short: r.short, tiny: r.tiny });
        }
        for (const s of prev) if (s.key === r.key && s.y0 < r.y1 - EPS && r.y0 < s.y1 - EPS) byKey.join(s.blk, r.blk);
      }
      prev = c.runs;
    }
    BLK.forEach((b, i) => { b.comp = byKey.find(i); });
  }
  const COMPS = {};
  for (const b of BLK) (COMPS[b.comp] ??= []).push(b);
  // label room: a block is cut wherever its run's height changes (Mexico's Spain lane runs on into the US row's Spain
  // lane, whose top moves with every US share), so each piece alone may be too short for a name. From each block, walk
  // right through touching blocks of the same component, keeping the band of height they all share: every step gives
  // one rectangle inside the component (b: the block it started from, for the name).
  for (const list of Object.values(COMPS)) {
    const next = new Map(list.map(b => [b, list.filter(s => Math.abs(s.a - b.b) < EPS && s.y0 < b.y1 - EPS && b.y0 < s.y1 - EPS)]));
    list.rects = [];
    for (const b of list) {
      let y0 = b.y0, y1 = b.y1, cur = b;
      for (let n = 0; n < 60 && y1 - y0 > .3; n++) {
        list.rects.push({ b, a: b.a, e: cur.b, y0, y1 });
        let best = null, ov = 0;
        for (const s of next.get(cur)) { const o = Math.min(y1, s.y1) - Math.max(y0, s.y0); if (o > ov) { ov = o; best = s; } }
        if (!best) break;
        y0 = Math.max(y0, best.y0); y1 = Math.min(y1, best.y1); cur = best;
      }
    }
  }

  // ---------- score ----------
  // At each moment, a ruler that shows as two or more separate stacks of rows is broken up there: every stack but the
  // tallest costs its height (in rows) for as long as it lasts, in row-years. So a late bridge (Bosnia reaching the
  // Habsburg block only through Montenegro's 1916–18 occupation) doesn't hide the decades it looks detached, and a
  // ruler that is gone and comes back (Yugoslavia before and after WWII) costs nothing. Name and status changes don't
  // split a ruler, and placeholders for many peoples (`many` on a holder: Local peoples, Indigenous nations) never count:
  // they were never one ruler. SPLITS lists the split-off stacks, joined across columns where they continue, costliest first.
  let score = 0;
  const openSp = {}, SPLITS = [];
  COLS.forEach(c => {
    const stacks = {};
    for (const r of c.runs) {
      const g = stacks[r.h.id] ??= [], top = g[g.length - 1];
      if (top && Math.abs(top.y1 - r.y0) < EPS) top.y1 = r.y1; else g.push({ y0: r.y0, y1: r.y1 });
    }
    const seen = new Set();
    for (const [id, g] of Object.entries(stacks)) {
      if (g.length < 2 || H[id].many) continue;
      g.sort((p, q) => (q.y1 - q.y0) - (p.y1 - p.y0));
      for (const st of g.slice(1)) {
        const cost = (st.y1 - st.y0) * (c.b - c.a), k = `${id}|${st.y0.toFixed(4)}|${st.y1.toFixed(4)}`;
        score += cost; seen.add(k);
        const sp = openSp[k];
        if (sp && Math.abs(sp.b - c.a) < EPS) { sp.b = c.b; sp.cost += cost; }
        else SPLITS.push(openSp[k] = { h: H[id], a: c.a, b: c.b, y0: st.y0, y1: st.y1, cost });
      }
    }
    for (const k of Object.keys(openSp)) if (!seen.has(k)) delete openSp[k];
  });
  // Breaks inside a row: where one period follows another, a ruler in both must carry on as one block: a break is one
  // of its pieces ending while a new piece starts that doesn't touch it (a jump). A piece just ending (Denmark taking
  // Holstein from the Empire's states) or a new piece elsewhere (Prussia annexing Hanover) is not a break. The user wants that everywhere
  // (2026-12-10): England's US lane jumping when France arrived read as two rulers. Each break costs BREAKW.
  const BREAKW = 50, BREAKS = [];
  const ov = (r, s) => r.y0 < s.y1 - EPS && s.y0 < r.y1 - EPS;
  for (const p of P) {
    const runs = g => { const out = []; let y = p.y; g.hs.forEach(([id], j) => { const z = y + g.lh[j], q = out[out.length - 1]; if (q && q.id === id) q.y1 = z; else out.push({ id, y0: y, y1: z }); y = z; }); return out; };
    for (let k = 1; k < p.seg.length; k++) {
      const A = runs(p.seg[k - 1]), B = runs(p.seg[k]);
      for (const id of new Set(A.map(r => r.id))) {
        const a = A.filter(r => r.id === id), b = B.filter(r => r.id === id);
        if (a.some(r => !b.some(q => ov(r, q))) && b.some(q => !a.some(r => ov(r, q)))) BREAKS.push({ p, h: H[id], t: p.seg[k].a });
      }
    }
  }
  score += BREAKW * BREAKS.length;
  for (const sp of SPLITS) sp.rows = P.filter(p => p.y < sp.y1 - EPS && p.y + p.h > sp.y0 + EPS).map(p => p.i);
  SPLITS.sort((p, q) => q.cost - p.cost);
  return { H, P, PH, T0, D, pick, nameAt, ofAt, stAt, segAt, COLS, BLK, COMPS, SPLITS, BREAKS, score: Math.round(score), splits: SPLITS.length };
}
