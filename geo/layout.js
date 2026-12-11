// Places view layout, shared by geo/app.js (drawing) and geo/score.mjs (scoring and searching row orders).
// geoLayout(GEO, NOW, open) prepares the rulers and the rows of GEO.places (one region's: callers pass { ...GEO, places }), cuts
// time into columns, joins touching pieces into blocks and components, and scores how badly rulers are broken up at each moment.
// open: a Set of place ids to show expanded (or 'all'); every other expandable place is shown in one row.
function geoLayout(GEO, NOW, open = new Set()) {
  const T0 = GEO.startYear, EPS = 1e-6;
  const D = s => { if (!s) return null; s = String(s).replace(/^~/, ''); const [y, m = 1, d = 1] = String(s).split('-').map(Number); return y + ((m - 1) * 30.44 + (d - 1)) / 365.25; };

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
  // with the same ruler count as one) get at least MINLANE rows: a thin sliver that stays visible, so a 2% toehold is
  // drawn near 2% and goes unlabelled until zoomed, rather than puffed up to label height (that made a staircase of
  // boxes in the US row); the rest share what is left by share. So a boundary moves only when a share changes or a
  // small ruler comes or goes, and a ruler listed in several lanes is drawn as if listed once.
  // lh holds the lane heights, hs the shares.
  const MINLANE = .2, BOOST = 3;
  function laneHeights(sh, H) {
    const runs = []; // [first lane, last lane, share]
    sh.forEach(([h, w], k) => { const r = runs[runs.length - 1]; if (r && sh[r[0]][0] === h) { r[1] = k; r[2] += w; } else runs.push([k, k, w]); });
    // a small run's height: BOOST times its share, up to the sliver, so it grows and shrinks with its share (a ruler
    // ramping in from nothing, or appearing with 0.3%, doesn't jump to a full sliver and shove its neighbours)
    const F = Math.min(MINLANE, H / Math.max(runs.filter(r => r[2] > EPS).length, 1)), fl = r => Math.min(F, BOOST * r[2] * H);
    const small = new Set();
    for (let changed = true; changed;) {
      changed = false;
      const rest = H - [...small].reduce((s, i) => s + fl(runs[i]), 0), tot = runs.reduce((s, r, i) => s + (small.has(i) ? 0 : r[2]), 0);
      runs.forEach((r, i) => { if (!small.has(i) && tot > 0 && r[2] / tot * rest < fl(r) - EPS) { small.add(i); changed = true; } });
    }
    if (small.size === runs.length) small.clear(); // all about equal and small: plain shares
    const rest = H - [...small].reduce((s, i) => s + fl(runs[i]), 0), tot = runs.reduce((s, r, i) => s + (small.has(i) ? 0 : r[2]), 0), lh = [];
    runs.forEach((r, i) => { const rh = small.has(i) ? fl(r) : tot > 0 ? r[2] / tot * rest : 0; for (let k = r[0]; k <= r[1]; k++) lh[k] = r[2] ? rh * sh[k][1] / r[2] : 0; });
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
    const heights = sh => p.h === 1 ? sh.map(([, w]) => w * p.h) : laneHeights(sh, p.h);
    p.seg = (ex || !p.dx ? p.t : p.c || collapse(p.t)).map(([d0, hs, note], k) => {
      const ramp = typeof d0 === 'string' && d0[0] === '~', d = ramp ? d0.slice(1) : d0;
      const list = typeof hs === 'string' ? [[hs, 1]] : hs.map(([h, w]) => [h, w]), tot = list.reduce((s, [, w]) => s + w, 0);
      const sh = list.map(([h, w]) => [h, w / tot]);
      return { a: d ? Math.max(D(d), T0) : T0, s: d, hs: sh, lh: heights(sh), note: note || '', k, ramp };
    });
    p.seg.forEach((g, k) => { g.b = k < p.seg.length - 1 ? p.seg[k + 1].a : NOW; g.e = p.seg[k + 1]?.s ?? null; });
    // Sloped periods: an entry dated '~1680' is reached gradually, so the period before it ramps from its own shares to
    // that entry's. Its lanes are both entries' rulers merged in order (a ruler missing at one end has share 0 there and
    // no height); he and lh1 are the shares and heights at its end, and lanes and shares in between are interpolated.
    p.seg.forEach((g, k) => {
      const n = p.seg[k + 1];
      if (!n?.ramp) return;
      if (n.note) { g.note = g.note ? g.note + ' ' + n.note : n.note; n.note = ''; } // the ramp's note describes the change, so the period that ramps
      const ids = g.hs.map(x => x[0]);
      n.hs.forEach(([id], j) => { if (ids.includes(id)) return; const prev = n.hs.slice(0, j).reverse().find(x => ids.includes(x[0])); ids.splice(prev ? ids.indexOf(prev[0]) + 1 : 0, 0, id); });
      const at = (hs, id) => hs.find(x => x[0] === id)?.[1] || 0;
      g.hs = ids.map(id => [id, at(g.hs, id)]); g.he = ids.map(id => [id, at(n.hs, id)]);
      g.lh = heights(g.hs); g.lh1 = heights(g.he); g.sl = true;
    });
  });
  const segAt = (p, t) => { for (const g of p.seg) if (t < g.b) return g; return p.seg[p.seg.length - 1]; };
  // a period's lane heights and shares at time t (they change only in a sloped period)
  const fr = (g, t) => g.b > g.a ? Math.min(Math.max((t - g.a) / (g.b - g.a), 0), 1) : 0;
  const lhAt = (g, t) => g.sl ? g.lh.map((h, k) => h + (g.lh1[k] - h) * fr(g, t)) : g.lh;
  const hsAt = (g, t) => g.sl ? g.hs.map(([id, w], k) => [id, w + (g.he[k][1] - w) * fr(g, t)]) : g.hs;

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
      // y0, y1 at the column's start; y0e, y1e at its end (they differ only in a sloped period)
      const g = segAt(p, tm), la = lhAt(g, a), lb = lhAt(g, b);
      let y = p.y, ye = p.y;
      for (const [k, [hid]] of g.hs.entries()) {
        const w = la[k], we = lb[k];
        if (w < EPS && we < EPS) continue;
        const h = H[hid], of = ofAt(h, tm), key = `${hid}|${nameAt(h, tm)}|${of || ''}`;
        const last = runs[runs.length - 1];
        if (last && last.key === key && Math.abs(last.y1 - y) < EPS && Math.abs(last.y1e - ye) < EPS) { last.y1 = y + w; last.y1e = ye + we; }
        else runs.push({ y0: y, y1: y + w, y0e: ye, y1e: ye + we, h, of, key, name: nameAt(h, tm), short: pick(h.nm, tm)[2], tiny: pick(h.nm, tm)[3] });
        y += w; ye += we;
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
        // a block is a run carried on through columns; top and bot are its edges as [t, y] points (straight unless sloped)
        const q = prev.find(s => s.key === r.key && Math.abs(s.y0e - r.y0) < EPS && Math.abs(s.y1e - r.y1) < EPS);
        if (q) {
          r.blk = q.blk; const B = BLK[q.blk]; B.b = c.b;
          const slope = Math.abs(r.y0e - r.y0) > EPS || Math.abs(r.y1e - r.y1) > EPS;
          if (slope || B.sl) { B.top.push([c.b, r.y0e]); B.bot.push([c.b, r.y1e]); } else { B.top[B.top.length - 1][0] = c.b; B.bot[B.bot.length - 1][0] = c.b; }
          if (slope) B.sl = true;
        } else {
          r.blk = BLK.length; byKey.par.push(BLK.length);
          BLK.push({ a: c.a, b: c.b, top: [[c.a, r.y0], [c.b, r.y0e]], bot: [[c.a, r.y1], [c.b, r.y1e]], sl: Math.abs(r.y0e - r.y0) > EPS || Math.abs(r.y1e - r.y1) > EPS, h: r.h, of: r.of, key: r.key, name: r.name, short: r.short, tiny: r.tiny });
        }
        for (const s of prev) if (s.key === r.key && s.y0e < r.y1 - EPS && r.y0 < s.y1e - EPS) byKey.join(s.blk, r.blk);
      }
      prev = c.runs;
    }
    // y0, y1: the block's full extent; iy0, iy1: the band it covers all along (where a label can go)
    BLK.forEach((b, i) => {
      b.comp = byKey.find(i);
      b.y0 = Math.min(...b.top.map(x => x[1])); b.y1 = Math.max(...b.bot.map(x => x[1]));
      b.iy0 = Math.max(...b.top.map(x => x[1])); b.iy1 = Math.min(...b.bot.map(x => x[1]));
    });
  }
  const COMPS = {};
  for (const b of BLK) (COMPS[b.comp] ??= []).push(b);
  // label room: a block is cut wherever its run's height changes (Mexico's Spain lane runs on into the US row's Spain
  // lane, whose top moves with every US share), so each piece alone may be too short for a name. From each block, walk
  // right through touching blocks of the same component, keeping the band of height they all share: every step gives
  // one rectangle inside the component (b: the block it started from, for the name).
  for (const list of Object.values(COMPS)) {
    const next = new Map(list.map(b => [b, list.filter(s => Math.abs(s.a - b.b) < EPS && s.iy0 < b.iy1 - EPS && b.iy0 < s.iy1 - EPS)]));
    list.rects = [];
    for (const b of list) {
      let y0 = b.iy0, y1 = b.iy1, cur = b;
      for (let n = 0; n < 60 && y1 - y0 > .3; n++) {
        list.rects.push({ b, a: b.a, e: cur.b, y0, y1 });
        let best = null, ov = 0;
        for (const s of next.get(cur)) { const o = Math.min(y1, s.iy1) - Math.max(y0, s.iy0); if (o > ov) { ov = o; best = s; } }
        if (!best) break;
        y0 = Math.max(y0, best.iy0); y1 = Math.min(y1, best.iy1); cur = best;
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
    for (const r of c.runs) { // (heights at the column's middle, for a sloped one)
      const g = stacks[r.h.id] ??= [], top = g[g.length - 1], y0 = (r.y0 + r.y0e) / 2, y1 = (r.y1 + r.y1e) / 2;
      if (top && Math.abs(top.y1 - y0) < EPS) top.y1 = y1; else g.push({ y0, y1 });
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
  for (const sp of SPLITS) sp.rows = P.filter(p => p.y < sp.y1 - EPS && p.y + p.h > sp.y0 + EPS).map(p => p.i);
  SPLITS.sort((p, q) => q.cost - p.cost);
  return { H, P, PH, T0, D, pick, nameAt, ofAt, stAt, segAt, lhAt, hsAt, COLS, BLK, COMPS, SPLITS, score: Math.round(score), splits: SPLITS.length };
}
