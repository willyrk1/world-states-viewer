// World States Timeline viewer. Reads REGIONS, DATA, EVENTS (data/*.js) and DISPLAY (display.js).
// Sections: helpers · model · layout · connectors & boxes · events · view · drawing · hit testing ·
//           navigation · details panel · search · interaction · boot.
{
const CFG = DISPLAY;
// Debug mode (local use; see README "Debugging the layout"): ?debug shows the crossing count and marks each
// crossing; ?try={"id":{"newRow":true},...} merges extra per-state overrides into DISPLAY.states for this load.
const QS = new URLSearchParams(location.search), DEBUG = QS.has('debug') || QS.has('try');
if (QS.has('try')) {
  try { for (const [id, o] of Object.entries(JSON.parse(QS.get('try')))) CFG.states[id] = { ...CFG.states[id], ...o }; }
  catch (err) { console.warn('?try is not valid JSON:', err.message); }
}
// Years: dates are written with historians' years, a leading '-' for BC ('-753-04-21' = 21 April 753 BC; there is no
// year 0). On the chart's number line 1 BC is 0, 2 BC is -1 and so on, so the scale has no gap.
const astro = y => y < 0 ? y + 1 : y;                      // historians' year -> number line
const yrLbl = y => y < 0 ? `${-y} BC` : y < 100 ? 'AD ' + y : String(y); // historians' year -> text
const tLbl = t => { const y = Math.floor(t + 1e-6); return yrLbl(y <= 0 ? y - 1 : y); }; // number line -> text
const parseD = s => { s = String(s); const bc = s[0] === '-'; const [y, m = 1, d = 1] = (bc ? s.slice(1) : s).split('-').map(Number); return [bc ? -y : y, m, d]; };
const T0 = astro(CFG.startYear);
const T0S = CFG.startYear <= 1 && CFG.startYear > 0 ? 'AD 1' : yrLbl(CFG.startYear); // how the start year is written in text
const now = new Date();
const NOW = now.getFullYear() + (now.getMonth() * 30.44 + now.getDate() - 1) / 365.25;
const AX = CFG.axisHeight, HH = CFG.headerHeight, HB = HH + (CFG.headerGap || 0); // HB: header band plus the gap below it

// ---------- helpers ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// 'YYYY[-MM[-DD]]' -> fractional year
const D = s => { if (!s) return null; const [y, m, d] = parseD(s); return astro(y) + ((m - 1) * 30.44 + (d - 1)) / 365.25; };
const fmtD = s => {
  if (!s) return '';
  const n = String(s).replace(/^-/, '').split('-').length, p = parseD(s), y = yrLbl(p[0]); // 'AD 9', not a bare 9 that reads like a day
  return n === 3 ? `${p[2]} ${MON[p[1] - 1]} ${y}` : n === 2 ? `${MON[p[1] - 1]} ${y}` : String(y);
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const OV = id => CFG.states[id] || {};   // per-state display overrides
const FONT = 'Overpass, system-ui, sans-serif';

const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
let pal, col;
function theme() {
  const dk = isDark();
  pal = {
    bg: dk ? '#10161c' : '#ffffff', ink: dk ? '#e8edf1' : '#14202b', muted: dk ? '#9ba7b1' : '#56616b',
    grid: dk ? 'rgba(232,237,241,.07)' : 'rgba(20,32,43,.07)',
    band: dk ? 'rgba(232,237,241,.05)' : 'rgba(20,32,43,.045)',
    hl: dk ? 'rgba(232,237,241,.10)' : 'rgba(20,32,43,.08)',
  };
  col = CFG.colors[dk ? 'dark' : 'light'];
}
const colorOf = x => OV(x.id).color || col[x.reg];

// ---------- model ----------
// ENT: id -> state; L: all states. Each state: a/b = start/end as fractional years (b null = today),
// pre = existed before T0, f/t = came from / went into, r = continues the row of, seg = name segments.
const ENT = {}, L = [];
{
  const hidden = id => OV(id).hide;
  const raw = [];
  for (const reg of REGIONS) for (const r of DATA[reg.id] || []) if (!hidden(r[0])) raw.push([reg.id, r]);
  const known = new Set(raw.map(([, r]) => r[0]));
  const keep = (ids, who) => (ids || []).filter(i => known.has(i) || (hidden(i) ? false : (console.warn(`${who}: unknown id '${i}'`), false)));
  for (const [reg, [id, name, s, e, o = {}]] of raw) {
    const x = {
      id, name, reg, s, e, a: s ? Math.max(D(s), T0) : T0, b: e ? D(e) : null, pre: !s || D(s) < T0,
      f: keep(o.f, id), t: keep(o.t, id), r: o.r && known.has(o.r) ? o.r : undefined,
      lim: !!o.lim, note: o.note || '', aka: o.aka || '', nm: o.n, q: o.q, began: o.began || '', ended: o.ended || '',
    };
    ENT[id] = x; L.push(x);
  }
}
const end = x => x.b ?? NOW;
for (const x of L) {
  const ns = x.nm || [[x.s, x.name]];
  x.seg = ns.map((n, i) => ({ a: i === 0 ? x.a : Math.max(D(n[0]), T0), n: n[1] }));
  x.seg.forEach((g, i) => g.b = i < x.seg.length - 1 ? x.seg[i + 1].a : end(x));
  // drop name segments that ended before the chart starts
  while (x.seg.length > 1 && x.seg[1].a <= T0) { x.seg.shift(); x.nm = x.nm.slice(1); }
}
const nameAt = (x, t) => { for (const g of x.seg) if (t < g.b) return g.n; return x.seg[x.seg.length - 1].n; };

// Chains: states sharing a row (via r). Keyed by the first state's id.
const chainKey = x => x.r ? chainKey(ENT[x.r]) : x.id;
const CH = {};
for (const x of L) { x.ck = chainKey(x); (CH[x.ck] ??= { key: x.ck, reg: ENT[x.ck].reg, ents: [] }).ents.push(x); }
// newRow override: a state starts a row of its own, taking the later states of its chain with it
// (Georgia 1918 leaves Kartli-Kakheti's row). rowPrev/rowNext keep the data's continuity for the details panel.
for (const c of Object.values(CH)) {
  c.ents.sort((p, q) => p.a - q.a);
  c.ents.forEach((e, i) => { e.rowPrev = c.ents[i - 1]; e.rowNext = c.ents[i + 1]; });
  let cur = c;
  for (const e of [...c.ents]) {
    if (e !== c.ents[0] && OV(e.id).newRow) cur = CH[e.id] = { key: e.id, reg: e.reg, ents: [] };
    if (cur !== c) { c.ents.splice(c.ents.indexOf(e), 1); cur.ents.push(e); e.ck = cur.key; }
  }
}
for (const c of Object.values(CH)) {
  c.ents.sort((p, q) => p.a - q.a);
  c.a = c.ents[0].a;
  // parent chain: where its first state came from, else what any of its states went into (same region only)
  const p = c.ents[0].f.map(i => ENT[i]).find(e => e.ck !== c.key) || c.ents.flatMap(e => e.t).map(i => ENT[i]).find(e => e.ck !== c.key);
  c.par = p && p.reg === c.reg ? p.ck : null;
  const u = OV(c.key).under;
  if (u === false) c.par = null;
  else if (u && ENT[u]) c.par = ENT[u].ck !== c.key && ENT[u].reg === c.reg ? ENT[u].ck : c.par;
  c.kids = [];
}
// break parent loops (A nested under B under A, e.g. after newRow or under): the row closing the loop goes top-level
for (const c of Object.values(CH)) {
  const seen = new Set([c.key]);
  for (let p = c.par; p; p = CH[p].par) { if (p === c.key) { c.par = null; break; } if (seen.has(p)) break; seen.add(p); }
}
for (const c of Object.values(CH)) if (c.par) CH[c.par].kids.push(c);
const KIDS = {}, INTO = {};
for (const x of L) { for (const p of x.f) (KIDS[p] ??= []).push(x); for (const q of x.t) (INTO[q] ??= []).push(x); }

// Connectors between chains (deduped). split: from parent to new state at its start; merge: at the state's end.
const CON = [];
{
  const seen = new Set();
  for (const x of L) {
    for (const p of x.f) { if (ENT[p].ck === x.ck) continue; const k = p + '>' + x.id; if (!seen.has(k)) { seen.add(k); CON.push({ from: p, to: x.id, t: x.a, kind: 'split' }); } }
    for (const q of x.t) { if (ENT[q].ck === x.ck) continue; const k = x.id + '>' + q; if (!seen.has(k)) { seen.add(k); CON.push({ from: x.id, to: q, t: end(x), kind: 'merge' }); } }
  }
  // links between the same two rows (Syria into the UAR in 1958 and back out in 1961): remember the
  // nearest other one, so the two curves can be kept from crossing when they are close
  const pairKey = c => [ENT[c.from].ck, ENT[c.to].ck].sort().join('|'), byPair = {};
  for (const c of CON) (byPair[pairKey(c)] ??= []).push(c);
  for (const c of CON) for (const o of byPair[pairKey(c)]) if (o !== c && (!c.near || Math.abs(o.t - c.t) < Math.abs(c.near.t - c.t))) c.near = o;
}

// ---------- layout: row order ----------
// ORDER is the list of rows top to bottom: k:'h' region header, k:'r' chain row, k:'l' lane for an outside
// parent (DISPLAY.lanes), k:'p' outgoing parent box (takes no row). hb = headers above, rb = rows above; a row's top is hb*HB + rb*rowHeight.
const crossFrom = e => e.f.filter(p => ENT[p].reg !== e.reg), crossTo = e => e.t.filter(p => ENT[p].reg !== e.reg);
// the outside parent a root chain groups under (first cross-region link of any of its states)
const groupKey = c => { for (const e of c.ents) { const g = crossFrom(e)[0] || crossTo(e)[0]; if (g) return g; } return null; };
// how late in par's chain kid attaches (offshoots of the latest stage sit closest)
const linkIndex = (par, kid) => { let m = -1; for (const e of kid.ents) for (const i of [...e.f, ...e.t]) { const j = par.ents.indexOf(ENT[i]); if (j > m) m = j; } return m; };
const order = key => OV(key).order ?? 0;
// Sort key for rows grouped under one parent (a lane, or a chain's nested rows), so the curves don't cross:
// rows only ever absorbed by it first, earliest on top (each curve rises after the rows above have ended), then
// rows that became independent of it, latest on top (each curve drops before the rows above have started).
// A row absorbed and later independent again (Đại Nam → North Vietnam) sorts by its independence: its old
// absorption curve then only passes rows that did not exist yet. Rows with no link to it go last.
const linkKey = (c, isPar) => {
  let split = Infinity, merge = Infinity;
  for (const e of c.ents) {
    if (e.f.some(isPar)) split = Math.min(split, e.a);
    if (e.t.some(isPar)) merge = Math.min(merge, end(e));
  }
  return split < Infinity ? 1e5 - split : merge;
};
// Then fine-tune that order by counting crossings. Every curve with one end in a row of the group (or in a
// row nested under it) and the other end outside that row's subtree is counted:
//   to something already placed (the parent, a lane, rows above the group): it crosses the group's rows above it;
//   to something not placed yet (rows below the group, e.g. Prussia below the German states): those below it;
//   to another row of the group: the rows between the two.
// A row is crossed when its line, or a line nested under it, exists at that moment. Long curves can cost a little
// too (curveLengthCost). Rows move one at a time to wherever the cost drops, until nothing improves, and only
// among rows with the same `order` value. Links to other regions are tags and are not counted, except to the
// group's own outside parent (the lane, on top).
const subtree = c => [c, ...c.kids.flatMap(subtree)];
// weight of crossing row c at time t: 0 if its line doesn't exist then; 0.2 if the line starts or ends within a
// year (crossings inside a fan of lines starting or ending together are hard to see); else 1
const alive = (c, t) => {
  let w = 0;
  for (const e of c.ents) if (e.a < t - 1e-3 && end(e) > t + 1e-3) w = Math.max(w, Math.min(t - e.a, end(e) - t) < 1 ? 0.2 : 1);
  return w;
};
const aliveSum = (chains, t) => chains.reduce((s, ch) => s + alive(ch, t), 0);
const forcedLinks = c => OV(c.from).links || OV(c.to).links;
const CONBY = {};
for (const c of CON) for (const id of [c.from, c.to]) (CONBY[ENT[id].ck] ??= new Set()).add(c);
const TAGCOST = 0.5; // a link shown as a text tag instead of a curve costs half a crossing
const outside = (chains, t) => [chains.length, aliveSum(chains, t)];
// LAYOUT.between(key, groupSets): chains that will sit between the group being ordered and a row placed later
// (rows of the current block not placed yet, then whole blocks up to the target's block)
const LAYOUT = { blocks: [], bi: 0, between(key, groupSets) {
  const inGroup = ck => groupSets.some(s => s.has(ck));
  const bj = this.blocks.findIndex(b => b.set.has(key));
  if (bj <= this.bi) return [];
  const rest = [...this.blocks[this.bi].set].filter(ck => !CH[ck].it && !inGroup(ck)).map(ck => CH[ck]);
  return [...rest, ...this.blocks.slice(this.bi + 1, bj).flatMap(b => [...b.set].map(ck => CH[ck]))];
} };
function uncross(rows, isPar) {
  const n = rows.length; if (n < 2 || n > 80) return rows;
  const subs = rows.map(subtree), inSub = subs.map(s => new Set(s.map(c => c.key)));
  const sibOf = ck => inSub.findIndex(s => s.has(ck));
  const sizes = subs.map(s => s.length), L = CFG.curveLengthCost;
  // each link: the row it belongs to (i), where its other end is (up / down / sibling j), and V[k] = cost of
  // passing row k (alive lines in k's subtree at the link's time, plus the length cost)
  const links = [];
  rows.forEach((_, i) => {
    const seen = new Set();
    for (const c of subs[i].flatMap(ch => [...(CONBY[ch.key] || [])])) {
      if (seen.has(c)) continue; seen.add(c);
      const inA = inSub[i].has(ENT[c.from].ck), inB = inSub[i].has(ENT[c.to].ck);
      if (inA === inB) continue;
      const other = ENT[inA ? c.to : c.from], me = ENT[inA ? c.from : c.to];
      // ext: rows outside the group that the curve passes whatever the order (between the group and the other
      // end), as [count, crossings]. A link more than farRows rows long is drawn as a text tag, which crosses
      // nothing, so moving a row can turn a link into a tag or a curve.
      let dir, ext = [0, 0], tag = true;
      if (other.reg !== me.reg) { if (!isPar(other.id)) continue; dir = 'up'; tag = false; }
      else {
        const j = sibOf(other.ck);
        dir = j >= 0 ? j : CH[other.ck].it ? 'up' : 'down';
        if (dir === 'up') { const lo = CH[other.ck].it.rb; ext = outside(ORDER.filter(r => r.k === 'r' && r.rb > lo).map(r => r.c), c.t); }
        if (dir === 'down') ext = outside(LAYOUT.between(other.ck, inSub), c.t);
      }
      if (forcedLinks(c) === 'curve') tag = false;
      links.push({ i, dir, ext, tag, V: subs.map((s, k) => aliveSum(s, c.t) + L * sizes[k]) });
    }
  });
  if (!links.length) return rows;
  const cost = o => {
    const pos = []; o.forEach((r, p) => pos[r] = p);
    let s = 0;
    for (const l of links) {
      const p = pos[l.i];
      let a, b;
      if (l.dir === 'up') { a = 0; b = p; } else if (l.dir === 'down') { a = p + 1; b = n; }
      else { const q = pos[l.dir]; a = Math.min(p, q) + 1; b = Math.max(p, q); }
      let x = l.ext[1], rows = l.ext[0];
      for (let k = a; k < b; k++) { x += l.V[o[k]]; rows += sizes[o[k]]; }
      s += l.tag && rows + 1 > CFG.farRows ? TAGCOST : x;
    }
    return s;
  };
  let o = rows.map((_, i) => i), best = cost(o);
  for (let pass = 0, moved = true; moved && pass < 30; pass++) {
    moved = false;
    for (let a = 0; a < n; a++) {
      const el = o[a], rest = o.filter((_, k) => k !== a);
      let bo = null, bc = best;
      for (let b = 0; b <= rest.length; b++) {
        const cand = [...rest.slice(0, b), el, ...rest.slice(b)];
        if (cand.some((x, k) => k && order(rows[cand[k - 1]].key) > order(rows[x].key))) continue; // keep `order` groups
        const cc = cost(cand); if (cc < bc - 1e-9) { bc = cc; bo = cand; }
      }
      if (bo) { o = bo; best = bc; moved = true; }
    }
  }
  return o.map(i => rows[i]);
}
const ORDER = []; let nH = 0, nR = 0; const PROX = {};
for (const reg of REGIONS) {
  ORDER.push({ k: 'h', reg: reg.id, hb: nH, rb: nR }); nH++;
  const roots = Object.values(CH).filter(c => c.reg === reg.id && !c.par);
  const byG = {};
  for (const c of roots) { const g = groupKey(c); if (g && OV(g).box !== false) (byG[g] ??= []).push(c); }
  const blocks = [], used = new Set();
  for (const [g, cs] of Object.entries(byG)) {
    if (cs.length < CFG.parentBoxMin && OV(g).box !== true) continue;
    cs.forEach(c => used.add(c));
    for (const c of cs) c.fl = linkKey(c, i => i === g);
    cs.sort((p, q) => order(p.key) - order(q.key) || (p.fl - q.fl || 0) || p.a - q.a || ENT[p.key].name.localeCompare(ENT[q.key].name));
    blocks.push({ g, cs, a: Math.min(...cs.map(c => c.a)), n: ENT[g].name, o: Math.min(...cs.map(c => order(c.key))) });
  }
  for (const c of roots) if (!used.has(c)) blocks.push({ cs: [c], a: c.a, n: ENT[c.key].name, o: order(c.key) });
  blocks.sort((p, q) => p.o - q.o || p.a - q.a || (p.g ? -1 : 0) - (q.g ? -1 : 0) || p.n.localeCompare(q.n));
  // before/after overrides: move a top-level block (with everything nested under it) next to another one
  // (a target can also be the outside parent of a lane group, e.g. 'ottoman' for the Ottoman lane in Europe)
  const blockOf = (id, lane) => ENT[id] && (blocks.find(b => b.cs.some(c => c.key === ENT[id].ck)) || lane && blocks.find(b => b.g && (b.g === id || b.g === ENT[id].ck)));
  for (const [id, o] of Object.entries(CFG.states || {})) {
    if (!o.before && !o.after) continue;
    const b = blockOf(id), t = blockOf(o.before || o.after, true);
    if (!b || !t) continue;
    if (t === b) continue; // both in one group: applied when the group is laid out (groupMoves)
    blocks.splice(blocks.indexOf(b), 1);
    blocks.splice(blocks.indexOf(t) + (o.before ? 0 : 1), 0, b);
  }
  // before/after between two rows of one group (e.g. Peru above Bolivia under "Spain ↑"), after uncross
  const groupMoves = b => {
    for (const [id, o] of Object.entries(CFG.states || {})) {
      const tid = o.before || o.after; if (!tid || !ENT[id] || !ENT[tid]) continue;
      const c = b.cs.find(c => c.key === ENT[id].ck), tc = b.cs.find(c => c.key === ENT[tid].ck);
      if (!c || !tc || c === tc) continue;
      b.cs.splice(b.cs.indexOf(c), 1);
      b.cs.splice(b.cs.indexOf(tc) + (o.before ? 0 : 1), 0, c);
    }
  };
  const dfs = c => {
    const it = { k: 'r', c, reg: reg.id, hb: nH, rb: nR }; c.it = it; ORDER.push(it); nR++;
    for (const k of c.kids) k.fl = linkKey(k, i => ENT[i].ck === c.key);
    c.kids.sort((p, q) => order(p.key) - order(q.key) || (p.fl - q.fl || 0) || linkIndex(c, q) - linkIndex(c, p) || p.a - q.a);
    c.kids = uncross(c.kids, i => ENT[i].ck === c.key);
    c.kids.forEach(dfs);
  };
  LAYOUT.blocks = blocks; blocks.forEach(b => b.set = new Set(b.cs.flatMap(subtree).map(c => c.key)));
  for (const b of blocks) {
    LAYOUT.bi = blocks.indexOf(b);
    if (b.g) { b.cs = uncross(b.cs, i => i === b.g); groupMoves(b); }
    if (b.g && (OV(b.g).lane ?? CFG.lanes)) {
      // lane: one thin row for the outside power, at the top of its group; every link to it lands here
      const ln = { k: 'l', of: b.g, reg: reg.id, hb: nH, rb: nR, a: Infinity, b: -Infinity }; nR++;
      ORDER.push(ln); PROX[reg.id + '|' + b.g] = ln;
      b.cs.forEach(c => c.ents.forEach(e => { e.gp = ln; }));
      b.cs.forEach(dfs);
    } else if (b.g) {
      const px = { k: 'p', of: b.g, reg: reg.id, hb: nH, r0: nR, mem: [], a: Infinity, b: -Infinity };
      ORDER.push(px); PROX[reg.id + '|' + b.g] = px;
      b.cs.forEach(c => c.ents.forEach(e => { e.gp = px; px.mem.push(e.id); }));
      b.cs.forEach(dfs); px.r1 = nR;
    } else b.cs.forEach(dfs);
  }
}

// ---------- connectors & boxes ----------
// Links into a local parent box go via the box; other long ones become "from X" / "→ X" tags. A tag between two
// rows of one region turns back into a curve when fitting the rows brings them within farRows (see isLong).
for (const x of L) { x.farFrom = []; x.farTo = []; }
for (const o of ORDER) if (o.k === 'p') { o.mem = []; o.mg = []; }
const markLong = c => {
  const A = ENT[c.from], B = ENT[c.to], ia = CH[A.ck].it, ib = CH[B.ck].it, force = forcedLinks(c);
  c.long = force === 'tag' ? true : force === 'curve' ? false : ia.reg !== ib.reg || Math.abs(ia.rb - ib.rb) > CFG.farRows;
  if (c.long && !force && ia.reg === ib.reg) { c.ia = ia; c.ib = ib; } // a tag only for the distance: may become a curve
  if (c.long) { if (c.kind === 'split') B.farFrom.push(c); else A.farTo.push(c); }
};
for (const c of CON) {
  const near = c.kind === 'split' ? ENT[c.to] : ENT[c.from], farId = c.kind === 'split' ? c.from : c.to;
  if (near.gp && near.gp.of === farId && ENT[farId].reg !== near.reg) {
    const px = near.gp;
    if (px.k === 'l') { c.lane = px; c.long = false; px.a = Math.min(px.a, c.t); px.b = Math.max(px.b, c.t); continue; }
    if (c.kind === 'split') { c.via = px; c.long = false; px.a = Math.min(px.a, c.t); px.b = Math.max(px.b, c.t); px.mem.push(near.id); }
    else px.mg.push(c);
    continue;
  }
  markLong(c);
}
// incoming boxes: absorptions into the same parent close in time share one box on the right
const INB = [];
for (const px of ORDER.filter(o => o.k === 'p')) {
  const ms = px.mg.sort((p, q) => p.t - q.t);
  let cl = [];
  const flush = () => {
    if (cl.length >= CFG.incomingBoxMin) {
      const rows = cl.map(c => CH[ENT[c.from].ck].it.rb);
      const q = { k: 'q', of: px.of, reg: px.reg, hb: px.hb, rmin: Math.min(...rows), rmax: Math.max(...rows), a: Math.min(...cl.map(c => c.t)), b: Math.max(...cl.map(c => c.t)), mem: cl.map(c => c.from) };
      cl.forEach(c => { c.via = q; c.long = false; }); INB.push(q);
    } else cl.forEach(markLong);
    cl = [];
  };
  for (const c of ms) { if (cl.length && c.t - cl[cl.length - 1].t > CFG.incomingBoxYears) flush(); cl.push(c); }
  flush();
}
const MERGEIN = {}; for (const c of CON) if (c.kind === 'merge') (MERGEIN[c.to] ??= []).push(c);
const BOXES = [...ORDER.filter(o => o.k === 'p' && o.mem.length), ...INB];
const LANES = ORDER.filter(o => o.k === 'l' && o.b >= o.a);
// the row a connector end is drawn on: the state's own row, or the lane standing in for an outside power
const rowOf = (c, id) => c.lane && c.lane.of === id ? c.lane : CH[ENT[id].ck].it;
const LANEPAD = 26; // px a lane runs past its first and last link, so the curves have room

// ---------- debug: crossings ----------
// A curve drawn between two rows of a region at time t crosses every row between them whose line exists at t.
// Long links (tags) and box links are not drawn as row-to-row curves and are not counted.
const CROSS = [];
if (DEBUG) {
  const rows = ORDER.filter(o => o.k === 'r');
  for (const c of CON) {
    if (c.long || c.via) continue;
    const ia = rowOf(c, c.from), ib = rowOf(c, c.to);
    if (ia.reg !== ib.reg) continue;
    const lo = Math.min(ia.rb, ib.rb), hi = Math.max(ia.rb, ib.rb);
    for (const r of rows) { const w = r.rb > lo && r.rb < hi ? alive(r.c, c.t) : 0; if (w) CROSS.push({ w, link: c.from + ' > ' + c.to, kind: c.kind, t: c.t, row: r.c.key, it: r }); }
  }
  // measure(over): crossing count with extra overrides, by loading the page in a hidden frame (needs serve.mjs)
  const measure = over => new Promise(res => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:-4000px;top:0;width:1200px;height:800px';
    f.src = location.pathname + '?debug&try=' + encodeURIComponent(JSON.stringify(over || {}));
    f.onload = () => setTimeout(() => { const d = f.contentWindow.TIMELINE_DEBUG; f.remove(); res(d ? d.score : null); }, 50);
    document.body.appendChild(f);
  });
  // greedy(ids, make, base): try make(id) for each id on top of base, keep what lowers the count (two passes)
  const greedy = async (ids, make = id => ({ [id]: { newRow: true } }), base = {}) => {
    let over = { ...base }, best = await measure(over); const start = best, kept = [];
    for (let pass = 0; pass < 2; pass++) for (const id of ids) {
      if (kept.includes(id)) continue;
      const cand = { ...over }; for (const [k, o] of Object.entries(make(id))) cand[k] = { ...cand[k], ...o };
      const x = await measure(cand); if (x != null && x < best) { best = x; over = cand; kept.push(id); }
    }
    return { start, best, kept, over };
  };
  window.TIMELINE_DEBUG = {
    count: CROSS.length,
    // score: crossings weighted as the layout weighs them (0.2 next to a line's start or end); measure() returns it
    score: Math.round(CROSS.reduce((s, x) => s + x.w, 0) * 10) / 10,
    crossings: CROSS.map(({ link, kind, t, row, w }) => ({ link, kind, year: Math.round(t * 10) / 10, crosses: row, weight: w })),
    byRow: Object.entries(CROSS.reduce((m, x) => (m[x.row] = (m[x.row] || 0) + x.w, m), {})).sort((a, b) => b[1] - a[1]),
    // states that continue a row after a gap of 3+ years: candidates for newRow
    newRowCandidates: L.filter(e => e.rowPrev && e.a - end(e.rowPrev) > 3 && !OV(e.id).newRow).map(e => e.id),
    // rowOrder(reg): the region's rows top to bottom (state keys; lanes and boxes as '[...]')
    rowOrder: reg => ORDER.filter(o => o.reg === reg && o.k !== 'h').map(o => o.k === 'r' ? o.c.key : `[${o.k}]`),
    // rowTree(reg): the same, indented by nesting, with each lane's outside power: shows what a before/after drags along
    rowTree: reg => ORDER.filter(o => o.reg === reg && o.k !== 'h').map(o => {
      if (o.k !== 'r') return `[${o.k}${o.of ? ' ' + o.of : ''}]`;
      let d = 0; for (let p = o.c.par; p && d < 50; p = CH[p].par) d++;
      return '  '.repeat(d) + o.c.key;
    }).join('\n'),
    states: CFG.states, measure, greedy,
  };
}
const tagNames = (ids, t) => [...new Set(ids.map(i => nameAt(ENT[i], t)))].join(', ');
// whether a link is drawn as a tag now: its rows' distance counts only the rows open in the years shown
const isLong = c => c.long && (!c.ia || Math.abs(c.ia.ru - c.ib.ru) > CFG.farRows);

// ---------- events ----------
const EV = EVENTS.map(e => ({ ...e, ids: e.ids.filter(i => ENT[i]), ta: D(e.a), tb: D(e.b || e.a), kind: 'event' }));
const EVI = Object.fromEntries(EV.map(e => [e.id, e]));
const REN = [];
for (const x of L) x.seg.forEach((g, i) => { if (i > 0) REN.push({ id: 'r-' + x.id + '-' + i, n: `${x.seg[i - 1].n} renamed ${g.n}`, a: x.nm[i][0], ta: g.a, tb: g.a, ids: [x.id], kind: 'rename' }); });
const EVALL = [...EV, ...REN];
const EVA = Object.fromEntries(EVALL.map(e => [e.id, e]));
const BANDS = CFG.bands.map(b => ({ a: D(b.from), b: D(b.to), n: b.label }));
document.getElementById('sub').textContent = `${L.length} sovereign states and ${EV.length} key events since ${T0S}`;
if (DEBUG) document.getElementById('sub').textContent += ` · Debug: ${CROSS.length} crossings, score ${TIMELINE_DEBUG.score} (red rings; small = next to a line end); TIMELINE_DEBUG in the console`;

// ---------- view ----------
const cv = document.getElementById('cv'), ctx = cv.getContext('2d'), stage = document.getElementById('stage'), tip = document.getElementById('tip');
let W = 800, H = 600, dpr = 1;
// x0 = year at the left edge, ppy = pixels per year, sy = vertical scroll, rh = row height
const v = { x0: T0 - 2, ppy: 6, sy: 0, rh: CFG.rowHeight };
// ---------- fitting rows to the years shown ----------
// With "Fit rows" on, a row (or lane) with nothing to draw in the years on screen shrinks away, so the rows that
// are in view close up; panning or zooming the years opens and closes rows, eased. it.f is a row's height as a
// fraction of v.rh, it.ru the height of the rows above it in those units. Headers keep their full height. Rows and
// lanes are numbered in ORDER order (rb), so FOLDABLE[rb] is the row with that rb and RU/RE[rb] its top and bottom.
let fold = true; try { fold = localStorage.getItem('wst-fold') !== '0'; } catch {}
const FOLDABLE = ORDER.filter(o => o.k === 'r' || o.k === 'l');
const RU = new Float64Array(nR + 1), RE = new Float64Array(nR + 1); let RUT = nR;
for (const it of FOLDABLE) it.iv = it.k === 'l' ? (it.b >= it.a ? [[it.a, it.b]] : []) : it.c.ents.map(x => [x.pre ? T0 - 1.6 : x.a, end(x)]);
// rows to keep open whatever the years: the selected state's, or the selected event's
function keepRows() {
  const s = new Set();
  if (sel && sel.type === 's') s.add(CH[ENT[sel.id].ck].it);
  else if (sel && sel.type === 'e') EVA[sel.id].ids.forEach(i => s.add(CH[ENT[i].ck].it));
  return s;
}
// target height of each row (by rb) for a view starting at year x0 with ppy pixels per year
function foldTargets(x0, ppy) {
  if (!fold) return FOLDABLE.map(() => 1);
  const m = 40 / ppy, ta = x0 - m, tb = x0 + W / ppy + m, keep = keepRows();
  return FOLDABLE.map(it => keep.has(it) || it.iv.some(([a, b]) => a <= tb && b >= ta) ? 1 : 0);
}
function placeRows(fs) {
  let u = 0;
  for (const it of ORDER) {
    if (it.k === 'h') it.ru = u;
    else if (it.k === 'r' || it.k === 'l') { it.f = fs[it.rb]; it.ru = u; RU[it.rb] = u; u += it.f; RE[it.rb] = u; }
  }
  RUT = u;
}
placeRows(FOLDABLE.map(() => 1));
const top = it => it.hb * HB + it.ru * v.rh;
const total = () => nH * HB + RUT * v.rh;
const hOf = it => it.k === 'h' ? HB : v.rh * it.f;
const RMOTION = matchMedia('(prefers-reduced-motion: reduce)');
let foldT = 0;
// called at the start of each frame: ease the rows toward their targets, keeping a row near the top third of the
// screen where it is, so the rows don't drift up and down while the years are panned
function stepFold() {
  const now = performance.now(), dt = foldT ? Math.min(34, now - foldT) : 16; foldT = now;
  if (anim) return; // animTo moves the heights along with the view
  const tg = foldTargets(v.x0, v.ppy), k = RMOTION.matches ? 1 : 1 - Math.exp(-dt / 70);
  let moving = false, changed = false;
  const fs = FOLDABLE.map((it, i) => {
    let f = it.f + (tg[i] - it.f) * k;
    if (Math.abs(tg[i] - f) < 0.004) f = tg[i]; else moving = true;
    if (f !== it.f) changed = true;
    return f;
  });
  if (!changed) { foldT = 0; return; }
  const mid = v.sy + (H - AX) / 3; let an = null, best = Infinity;
  for (const it of ORDER) if (it.k === 'h' || ((it.k === 'r' || it.k === 'l') && tg[it.rb] === 1 && it.f > 0.5)) { const d = Math.abs(top(it) - mid); if (d < best) { best = d; an = it; } }
  const off = an ? top(an) - v.sy : 0;
  placeRows(fs);
  if (an) v.sy = top(an) - off;
  clamp();
  if (moving) req(); else foldT = 0;
}
const X = t => (t - v.x0) * v.ppy, T = px => px / v.ppy + v.x0;
const minP = () => W / (NOW + 2 - (T0 - 3)), maxP = () => W / 0.25;
function clamp() {
  v.ppy = Math.min(maxP(), Math.max(minP(), v.ppy));
  const span = W / v.ppy;
  v.x0 = Math.min(NOW + 2 - span, Math.max(T0 - 3, v.x0));
  v.rh = Math.min(44, Math.max(5, v.rh));
  v.sy = Math.min(Math.max(0, total() - (H - AX) + 30), Math.max(0, v.sy));
}
const lineY = it => AX + top(it) - v.sy + hOf(it) * (v.rh >= 13 ? 0.72 : 0.5);
let sel = null, hov = null, hiE = new Set(), dirty = false;
let booted = false; // the hash is only written once the boot has read it
const req = () => { if (!dirty) { dirty = true; requestAnimationFrame(draw); } queueHash(); };

// ---------- drawing ----------
function boxGeo(it) {
  const P = ENT[it.of], fs = Math.max(11, Math.min(13, v.rh * 0.62)), font = `800 ${fs}px ${FONT}`;
  ctx.font = font;
  const nm = nameAt(P, it.k === 'q' ? it.b : (it.a + it.b) / 2) + ' ↑', bw = ctx.measureText(nm).width + 16, bh = Math.max(10, Math.min(v.rh + 4, 24));
  let cy, bx, ax;
  if (it.k === 'q') { cy = AX - v.sy + it.hb * HB + (RU[it.rmin] + RE[it.rmax]) / 2 * v.rh; bx = X(it.b) + CFG.boxGap; ax = bx; }
  else { cy = AX - v.sy + it.hb * HB + (RU[it.r0] + RE[it.r1 - 1]) / 2 * v.rh; bx = X(it.a) - CFG.boxGap - bw; if (bx < 4) bx = 4; ax = bx + bw; }
  it.bx = bx; it.bw = bw; it.cy = cy; it.bh = bh;
  return { nm, bw, bh, cy, bx, ax, font };
}
function draw() {
  dirty = false; stepFold(); updNav();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H);
  const ta = T(0), tb = T(W), lab = v.rh >= 13, th = Math.max(1.6, Math.min(7, v.rh * 0.22)), fs = Math.max(11, Math.min(14, v.rh * 0.58));
  const step = tickStep();
  ctx.save(); ctx.beginPath(); ctx.rect(0, AX, W, H - AX); ctx.clip();
  // shaded bands
  for (const { a, b } of BANDS) { const x1 = X(a), x2 = X(b); if (x2 < 0 || x1 > W) continue; ctx.fillStyle = pal.band; ctx.fillRect(x1, AX, x2 - x1, H - AX); }
  // grid
  ctx.strokeStyle = pal.grid; ctx.lineWidth = 1; ctx.beginPath();
  for (const t of ticks(step, ta, tb)) { const x = Math.round(X(t)) + .5; ctx.moveTo(x, AX); ctx.lineTo(x, H); }
  ctx.stroke();
  // selected event span
  if (sel && sel.type === 'e') { const e = EVA[sel.id], x1 = X(e.ta), x2 = Math.max(X(e.tb), x1 + 2); ctx.fillStyle = pal.hl; ctx.fillRect(x1 - 1, AX, x2 - x1 + 2, H - AX); }
  // visible rows
  const vis = [];
  for (const it of ORDER) { if (it.k !== 'r' || it.f < 0.01) continue; const y = AX + top(it) - v.sy; if (y > H || y + hOf(it) < AX) continue; vis.push(it); }
  if (sel && sel.type === 's') { const it = CH[ENT[sel.id].ck].it, y = AX + top(it) - v.sy; ctx.fillStyle = col[it.reg] + '22'; ctx.fillRect(0, y, W, hOf(it)); }
  const dim = sel ? 0.28 : 1;
  // connectors. Links between neighbouring rows are drawn on top, after the labels (pass 1): otherwise the
  // white outline of a label starting at the same date ("Vietnam" in 1976) erases them.
  const drawCons = pass => { for (const c of CON) {
    if (pass === 0) c.ex = null;
    const x = X(c.t); if ((x < -40 && !c.via) || x > W + 40) continue;
    const A = ENT[c.from], B = ENT[c.to], gv = c.via ? boxGeo(c.via) : null;
    const ya = gv && c.kind === 'split' ? gv.cy : lineY(rowOf(c, c.from)), yb = gv && c.kind === 'merge' ? gv.cy : lineY(rowOf(c, c.to));
    if (Math.max(ya, yb) < AX || Math.min(ya, yb) > H) continue;
    const on = sel && (sel.type === 's' ? (c.from === sel.id || c.to === sel.id) : (hiE.has(c.from) && hiE.has(c.to)));
    const hv = hov && (c.from === hov.id || c.to === hov.id);
    if (isLong(c) && !on && !hv) continue;
    // Between neighbouring rows an S-curve hides behind the two lines and the end dot, so draw a wider
    // straight diagonal there instead (South Vietnam into Vietnam).
    const short = Math.abs(yb - ya) <= v.rh * 1.5;
    let dx = short ? 16 : Math.min(26, Math.abs(yb - ya) * 0.3 + 6);
    if (c.near) dx = Math.min(dx, Math.max(2, Math.abs(X(c.near.t) - x) / 2 - 2));
    // a split leaves its source's line dx before the date: never start it before the source began, or a very short
    // source (the two-month Mali Federation, Senegal) leaves the curve starting in empty space
    if (c.kind === 'split' && !gv && !c.lane) dx = Math.min(dx, Math.max(3, x - X(A.a)));
    if (c.kind === 'merge' && !gv) c.ex = x + dx; // where it lands, so the target's label can start after it
    if (short !== (pass === 1)) continue;
    const k1 = short ? 1 / 3 : 1 / 2, k2 = short ? 2 / 3 : 1 / 2;
    ctx.strokeStyle = colorOf(c.kind === 'split' ? B : A); ctx.globalAlpha = on || hv ? 1 : sel ? 0.1 : 0.38; ctx.lineWidth = on || hv ? 2.2 : 1.2; ctx.setLineDash([]);
    ctx.beginPath();
    if (gv) {
      const bx = gv.ax, mx = (bx + x) / 2;
      if (c.kind === 'split') { ctx.moveTo(bx, ya); ctx.bezierCurveTo(mx, ya, mx, yb, x, yb); } else { ctx.moveTo(x, ya); ctx.bezierCurveTo(mx, ya, mx, yb, bx, yb); }
    } else if (c.kind === 'split') { ctx.moveTo(x - dx, ya); ctx.bezierCurveTo(x - dx * (1 - k1), short ? ya + (yb - ya) * k1 : ya, x - dx * (1 - k2), short ? ya + (yb - ya) * k2 : yb, x, yb); }
    else { ctx.moveTo(x, ya); ctx.bezierCurveTo(x + dx * k1, short ? ya + (yb - ya) * k1 : ya, x + dx * k2, short ? ya + (yb - ya) * k2 : yb, x + dx, yb); }
    ctx.stroke();
  } ctx.globalAlpha = 1; };
  drawCons(0);
  // lanes: a thin line in the outside power's colour from its first to its last link, labelled with its name
  for (const ln of LANES) {
    const ly = lineY(ln), P = ENT[ln.of], C = colorOf(P), x1 = X(ln.a) - LANEPAD, x2 = X(ln.b) + LANEPAD;
    if (ly < AX - 10 || ly > H + 10 || x2 < 0 || x1 > W) continue;
    const on = (sel && hiE.has(ln.of)) || hov === P;
    ctx.globalAlpha = sel && !on ? dim : on ? 1 : 0.7; ctx.strokeStyle = C; ctx.lineWidth = Math.max(1.2, th * (on ? 0.7 : 0.45)); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x1, ly); ctx.lineTo(x2, ly); ctx.stroke();
    if (!lab && !on) continue;
    ctx.font = `800 ${fs}px ${FONT}`; ctx.fillStyle = C; ctx.lineWidth = 3; ctx.strokeStyle = pal.bg;
    const segs = P.seg.filter(g => g.b > ln.a && g.a <= ln.b);
    segs.forEach((g, i) => {
      const lx = Math.max(i ? X(g.a) : x1, 0) + 4, rx = (i < segs.length - 1 ? X(g.b) : x2) - 4;
      let s = g.n;
      if (ctx.measureText(s).width > rx - lx) { while (s.length > 1 && ctx.measureText(s + '…').width > rx - lx) s = s.slice(0, -1); s += '…'; if (s.length < 3) return; }
      const by = lab ? ly - th / 2 - 3 : ly - th - 3;
      ctx.strokeText(s, lx, by); ctx.fillText(s, lx, by);
    });
  }
  ctx.globalAlpha = 1;
  // labels
  ctx.textBaseline = 'alphabetic';
  for (const it of vis) {
    const ly = lineY(it);
    for (const x of it.c.ents) {
      const on = hiE.has(x.id); if (!lab && !(sel && sel.id === x.id) && hov !== x) continue;
      for (const g of x.seg) {
        let lx = Math.max(X(g.a), 0) + 4;
        // start the label after a merge curve that lands where it would begin (South Vietnam into Vietnam)
        for (const c of MERGEIN[x.id] || []) if (c.ex != null && c.ex + 4 > lx && X(c.t) < lx + 8) lx = c.ex + 4;
        const rx = X(g.b) - 4, room = rx - lx;
        if (room < 22 || rx < 0 || lx > W) continue;
        ctx.font = `${on ? 800 : 600} ${fs}px ${FONT}`;
        let s = g.n;
        if (ctx.measureText(s).width > room) { while (s.length > 1 && ctx.measureText(s + '…').width > room) s = s.slice(0, -1); s += '…'; if (s.length < 3) continue; }
        ctx.globalAlpha = sel && !on ? 0.4 : 1; ctx.fillStyle = pal.ink;
        const by = lab ? ly - th / 2 - 3 : ly - th - 3;
        ctx.lineWidth = 3; ctx.strokeStyle = pal.bg; ctx.strokeText(s, lx, by); ctx.fillText(s, lx, by);
        let used = lx + ctx.measureText(s).width;
        ctx.font = `400 ${fs}px ${FONT}`; ctx.fillStyle = pal.muted;
        const ff = g === x.seg[0] && s === g.n ? x.farFrom.filter(isLong).map(c => c.from) : [];
        const ft = g === x.seg[x.seg.length - 1] && x.b != null ? x.farTo.filter(isLong).map(c => c.to) : [];
        if (ff.length) {
          const tg = 'from ' + tagNames(ff, x.a), w = ctx.measureText(tg).width;
          if (used + 8 + w <= rx) { ctx.strokeText(tg, used + 8, by); ctx.fillText(tg, used + 8, by); used += 8 + w; }
        }
        if (ft.length) {
          const tg = '→ ' + tagNames(ft, x.b), w = ctx.measureText(tg).width, tx = X(x.b) - 8 - w;
          if (tx > used + 10 && tx < W) { ctx.strokeText(tg, tx, by); ctx.fillText(tg, tx, by); }
        }
      }
    }
  }
  ctx.globalAlpha = 1;
  // state lines, after the labels: a label's outline masks curves behind it but must not hide a row or its circles
  const dots = [];
  for (const it of vis) {
    const ly = lineY(it), es = it.c.ents;
    // dotted gap between consecutive states on one row
    for (let i = 1; i < es.length; i++) {
      const p = es[i - 1], q = es[i];
      if (q.a - end(p) > 0.01) {
        const x1 = X(end(p)), x2 = X(q.a); if (x2 < 0 || x1 > W) continue;
        ctx.globalAlpha = (sel && !(hiE.has(p.id) || hiE.has(q.id)) ? dim : 1) * 0.55; ctx.strokeStyle = colorOf(q); ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
        ctx.beginPath(); ctx.moveTo(x1, ly); ctx.lineTo(x2, ly); ctx.stroke();
      }
    }
    for (const x of es) {
      const x1 = X(x.a), x2 = X(end(x)); if (x2 < -10 || x1 > W + 10) continue;
      const on = hiE.has(x.id), h = hov === x, C = colorOf(x);
      ctx.globalAlpha = sel && !on ? dim : 1; ctx.strokeStyle = C; ctx.lineWidth = th * (h || (sel && sel.id === x.id) ? 1.5 : 1); ctx.lineCap = 'butt';
      ctx.setLineDash(x.lim ? [Math.max(4, th * 2), Math.max(3, th * 1.4)] : []);
      ctx.beginPath(); ctx.moveTo(x1, ly); ctx.lineTo(x2, ly); ctx.stroke(); ctx.setLineDash([]);
      if (x.pre) { ctx.lineWidth = 1.2; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(X(T0 - 1.6), ly); ctx.lineTo(x1, ly); ctx.stroke(); ctx.setLineDash([]); }
      ctx.lineWidth = 1.3;
      for (let i = 1; i < x.seg.length; i++) { const sx = X(x.seg[i].a); ctx.beginPath(); ctx.moveTo(sx, ly - th * 1.4); ctx.lineTo(sx, ly + th * 1.4); ctx.stroke(); }
      const r = Math.max(2, th * 0.75);
      if (!x.pre) dots.push([x1, ly, r, C, ctx.globalAlpha]);
      if (x.b != null) dots.push([x2, ly, r, C, ctx.globalAlpha]);
    }
  }
  ctx.globalAlpha = 1;
  drawCons(1);
  // start/end circles last, so no line (diagonal links included) runs into them. The fill is opaque even on a
  // dimmed row, or the row's own line would show through it.
  ctx.lineWidth = 1.4; ctx.fillStyle = pal.bg;
  for (const [x, y, r, C, a] of dots) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.globalAlpha = 1; ctx.fill(); ctx.globalAlpha = a; ctx.strokeStyle = C; ctx.stroke(); }
  ctx.globalAlpha = 1;
  // parent boxes
  for (const it of BOXES) {
    // a box whose rows have all closed up (its links are off screen) points at nothing: leave it out
    if ((it.k === 'q' ? RE[it.rmax] - RU[it.rmin] : RE[it.r1 - 1] - RU[it.r0]) < 0.5) { it.bx = null; continue; }
    const g = boxGeo(it), P = ENT[it.of], C = colorOf(P);
    const on = (sel && hiE.has(it.of) && it.mem.some(m => hiE.has(m))) || (hov && (hov.id === it.of || it.mem.includes(hov.id)));
    if (on) {
      const py = lineY(CH[P.ck].it), lx = g.bx + g.bw / 2;
      ctx.globalAlpha = 1; ctx.strokeStyle = C; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(lx, g.cy); ctx.lineTo(lx, py); ctx.stroke();
      ctx.fillStyle = C; ctx.beginPath(); ctx.arc(lx, py, 3.5, 0, 7); ctx.fill();
    }
    if (g.cy < AX - 20 || g.cy > H + 20) continue;
    ctx.globalAlpha = sel && !on ? dim : 1; ctx.font = g.font;
    if (v.rh >= 7) {
      ctx.fillStyle = C; ctx.beginPath(); ctx.roundRect(g.bx, g.cy - g.bh / 2, g.bw, g.bh, 6); ctx.fill();
      ctx.fillStyle = pal.bg; ctx.textBaseline = 'middle'; ctx.fillText(g.nm, g.bx + 8, g.cy + 1); ctx.textBaseline = 'alphabetic';
    }
  }
  ctx.globalAlpha = 1;
  // band labels
  ctx.font = `600 12px ${FONT}`; ctx.fillStyle = pal.muted;
  for (const { a, b, n } of BANDS) {
    const x1 = X(a), x2 = X(b), w = ctx.measureText(n).width;
    if (x2 - x1 > w + 8 && x2 > 0 && x1 < W) { const lx = Math.max(x1 + 4, 4); if (lx + w < x2) ctx.fillText(n, lx, H - 8); }
  }
  // region headers
  for (const it of ORDER) {
    if (it.k !== 'h') continue;
    const y = AX + top(it) - v.sy; if (y > H || y + HH < AX) continue;
    const reg = REGIONS.find(r => r.id === it.reg);
    ctx.fillStyle = pal.bg; ctx.fillRect(0, y, W, HH); ctx.fillStyle = col[it.reg] + '26'; ctx.fillRect(0, y, W, HH); ctx.fillStyle = col[it.reg]; ctx.fillRect(0, y + HH - 2, W, 2);
    ctx.fillStyle = pal.ink; ctx.font = `800 14px ${FONT}`; ctx.fillText(reg.name, 10, y + 19);
  }
  // debug: a red ring at each crossing
  if (DEBUG) {
    ctx.globalAlpha = 1; ctx.strokeStyle = '#e0245e'; ctx.lineWidth = 2;
    for (const x of CROSS) { const px = X(x.t), py = lineY(x.it); if (px < -5 || px > W + 5 || py < AX || py > H) continue; ctx.beginPath(); ctx.arc(px, py, x.w < 1 ? 3 : 5, 0, 7); ctx.stroke(); }
  }
  ctx.restore();
  // axis
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, AX); ctx.fillStyle = pal.grid; ctx.fillRect(0, AX - 1, W, 1);
  ctx.fillStyle = pal.ink; ctx.font = `600 13px ${FONT}`;
  for (const t of ticks(step, ta, tb)) {
    const x = X(t); ctx.fillRect(Math.round(x), AX - 6, 1, 6);
    let s;
    if (step >= 1) s = tLbl(t);
    else { const m = Math.round((t - Math.floor(t + 1e-6)) * 12) % 12; s = m === 0 ? tLbl(t) : MON[m]; }
    const w = ctx.measureText(s).width; if (x - w / 2 > -2 && x + w / 2 < W + 2) ctx.fillText(s, x - w / 2, 19);
  }
}
function tickStep() { for (const s of [1 / 12, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]) if (s * v.ppy >= (s < 1 ? 46 : 58)) return s; return 500; }
// round years on both sides of AD 1: AD s, 2s, ... and s BC, 2s BC, ... (as number-line positions)
function yearTicks(s, a, b) {
  const out = [];
  for (let k = Math.max(1, Math.ceil((1 - b) / s)); 1 - k * s >= a; k++) out.unshift(1 - k * s);
  for (let t = Math.max(s, Math.ceil(a / s) * s); t <= b; t += s) out.push(t);
  return out;
}
function ticks(s, a, b) {
  const out = [];
  if (s >= 1) yearTicks(s, a, b).forEach(t => out.push(t));
  else { const sm = Math.round(s * 12); for (let m = Math.ceil(a * 12 / sm) * sm; m / 12 <= b; m += sm) out.push(m / 12); }
  return out;
}

function resize() { const r = stage.getBoundingClientRect(); W = r.width; H = r.height; dpr = window.devicePixelRatio || 1; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); clamp(); req(); }
new ResizeObserver(resize).observe(stage);

// ---------- hit testing ----------
function rowAt(py) { const c = py - AX + v.sy; for (const it of ORDER) { if (it.k === 'p') continue; const t = top(it), h = hOf(it); if (c >= t && c < t + h) return it; } return null; }
function entAt(px, py) {
  if (py < AX) return null;
  for (const b of BOXES) if (b.bx != null && px >= b.bx && px <= b.bx + b.bw && Math.abs(py - b.cy) <= b.bh / 2) return ENT[b.of];
  const it = rowAt(py), t = T(px), tol = 6 / v.ppy;
  if (it && it.k === 'l') return t >= it.a - LANEPAD / v.ppy && t <= it.b + LANEPAD / v.ppy ? ENT[it.of] : null;
  if (!it || it.k !== 'r') return null;
  return it.c.ents.find(x => t >= x.a - tol && t <= end(x) + tol) || null;
}

// ---------- animation / navigation ----------
let anim = null;
function animTo(to) {
  const from = { ...v }, t0 = performance.now(), dur = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 480;
  anim = to;
  // rows open and close along with the move, ending exactly at the layout to.sy was worked out for
  const f0 = FOLDABLE.map(it => it.f), f1 = foldTargets(to.x0, to.ppy);
  const st = n => {
    if (anim !== to) return;
    const p = Math.min(1, (n - t0) / dur), e = p < .5 ? 2 * p * p : 1 - ((-2 * p + 2) ** 2) / 2;
    placeRows(f0.map((f, i) => f + (f1[i] - f) * e));
    v.ppy = Math.exp(Math.log(from.ppy) + (Math.log(to.ppy) - Math.log(from.ppy)) * e); v.x0 = from.x0 + (to.x0 - from.x0) * e; v.rh = from.rh + (to.rh - from.rh) * e; v.sy = from.sy + (to.sy - from.sy) * e;
    clamp(); req(); if (p < 1) requestAnimationFrame(st); else anim = null;
  };
  requestAnimationFrame(st);
}
function viewFor(ta, tb, chains, minSpan) {
  const span = Math.max((tb - ta) * 1.5, minSpan), ppy = Math.min(maxP(), Math.max(minP(), W / span)), x0 = (ta + tb) / 2 - W / ppy / 2;
  const its = chains.map(c => c.it), vh = H - AX - 40;
  // row positions as they will be once the rows have fitted to the new years
  const fs = foldTargets(x0, ppy), ru = rb => { let u = 0; for (let j = 0; j < rb; j++) u += fs[j]; return u; };
  const rus = its.map(it => ru(it.rb));
  const ext = r => { const tops = its.map((it, i) => it.hb * HB + rus[i] * r); return [Math.min(...tops), Math.max(...tops) + r]; };
  const hbs = its.map(i => i.hb), fit = (vh - (Math.max(...hbs) - Math.min(...hbs)) * HB) / (Math.max(...rus) - Math.min(...rus) + 1);
  const rh = Math.max(5, Math.min(44, Math.max(v.rh, 15), fit)); const [a, b] = ext(rh);
  return { ppy, x0, rh, sy: (a + b) / 2 - (H - AX) / 2 };
}
function goEntity(id) { const x = ENT[id]; animTo(viewFor(x.a, end(x), [CH[x.ck]], 12)); }
function goEvent(id) { const e = EVA[id]; const cs = [...new Set(e.ids.map(i => CH[ENT[i].ck]))]; if (cs.length) animTo(viewFor(e.ta, e.tb, cs, 10)); }

// ---------- selection & details panel ----------
const panel = document.getElementById('panel');
const dot = x => `<i style="background:${colorOf(x)}"></i>`;
// t: the year the link happened, to name the state as it was called then (the Dutch Republic, not the Batavian Republic, in 1662)
const chip = (x, t) => `<button data-s="${esc(x.id)}">${dot(x)}${esc(t == null ? x.name : nameAt(x, t))}</button>`;
const span = x => `${x.pre ? (x.s ? fmtD(x.s) : 'Before ' + T0S) : fmtD(x.s)} – ${x.e ? fmtD(x.e) : 'today'}`;
function select(s, nav) {
  sel = s; hiE = new Set();
  if (s && s.type === 's') {
    const x = ENT[s.id];
    hiE.add(x.id); x.f.forEach(i => hiE.add(i)); x.t.forEach(i => hiE.add(i)); (KIDS[x.id] || []).forEach(k => hiE.add(k.id)); (INTO[x.id] || []).forEach(k => hiE.add(k.id)); CH[x.ck].ents.forEach(e => hiE.add(e.id));
    if (nav) goEntity(s.id); renderEntity(x); setHash('s-' + x.id.replace(/_/g, '-'));
  } else if (s && s.type === 'e') {
    const e = EVA[s.id]; e.ids.forEach(i => hiE.add(i)); if (nav) goEvent(s.id); renderEvent(e); setHash(e.kind === 'event' ? e.id : '');
  } else { renderHome(); setHash(''); }
  if (nav) panel.classList.remove('min');
  panel.scrollTop = 0; req();
}
// ---------- link to this view ----------
// The hash says what is selected and where the view is, so a bookmark opens the same view:
// #s-france&y=1500,1800&rh=20&top=s-gaul,0.3 (y: first and last year on screen, on the number line; rh: row height;
// top: the row at the top edge, named by a state of its row or h-<region> for a header, and how far below its top
// in rows). A link with only the selection (#s-france, #velvet-divorce) zooms to it as before.
let hashSel = '', hashTimer = 0;
const rowKey = it => it.k === 'h' ? 'h-' + it.reg : 's-' + it.c.ents[0].id.replace(/_/g, '-');
function viewHash() {
  let an = null;
  for (const it of ORDER) { if (it.k !== 'h' && !(it.k === 'r' && it.f > 0.01)) continue; if (top(it) > v.sy + 0.5) break; an = it; }
  const r = n => +n.toFixed(v.ppy > 200 ? 3 : 2);
  return `y=${r(v.x0)},${r(T(W))}&rh=${+v.rh.toFixed(1)}` + (an ? `&top=${rowKey(an)},${+((v.sy - top(an)) / v.rh).toFixed(2)}` : '');
}
function writeHash() {
  hashTimer = 0; if (anim) { queueHash(); return; }   // wait for a move to finish
  const h = (hashSel ? hashSel + '&' : '') + viewHash();
  if (location.hash.slice(1) !== h) try { history.replaceState(null, '', '#' + h); } catch (_) {}
}
function queueHash() { if (booted && !hashTimer) hashTimer = setTimeout(writeHash, 300); }
function setHash(h) { hashSel = h; queueHash(); }
function evRow(e) { return `<li data-e="${esc(e.id)}"><span class="d">${esc(fmtD(e.a))}</span><span${e.kind === 'rename' ? ' class="auto"' : ''}>${esc(e.n)}</span></li>`; }
function renderHome() {
  // grouped by decade: 1–9 BC, AD 1–9, 10s, ...; 750s BC = 759–750 BC
  const decLbl = t => { const y = Math.floor(t + 1e-6); if (y <= 0) { const b = Math.floor((1 - y) / 10) * 10; return b ? b + 's BC' : '1–9 BC'; } const d = Math.floor(y / 10) * 10; return d ? d + 's' : 'AD 1–9'; };
  const byDec = new Map();
  for (const e of [...EV].sort((p, q) => p.ta - q.ta)) { const k = decLbl(e.ta); byDec.has(k) || byDec.set(k, []); byDec.get(k).push(e); }
  panel.innerHTML = `<h2>Key events</h2><p class="meta">Pick an event to jump the chart to it, or click any line.</p>` +
    [...byDec].map(([d, l]) => `<div class="dec">${d}</div><ol class="ev">${l.map(evRow).join('')}</ol>`).join('') +
    `<p class="note">Sovereign states and a few de facto ones, dated to the day where known. Compiled by hand and checked against Wikidata. Wartime occupations with governments in exile are shown as continuous unless the state was annexed or dissolved.</p>`;
}
function renderEntity(x) {
  const prev = x.rowPrev, next = x.rowNext; // as in the data, even where newRow splits the row
  const from = [...x.f.map(k => ENT[k]), ...(prev && !x.f.includes(prev.id) ? [prev] : [])];
  const to = [...x.t.map(k => ENT[k]), ...(KIDS[x.id] || []).filter(k => k !== next), ...(next ? [next] : [])];
  const evs = EVALL.filter(e => e.ids.includes(x.id)).sort((p, q) => p.ta - q.ta);
  const before = x.s ? fmtD(x.s) : 'before ' + T0S;
  panel.innerHTML = `<div class="top"><button data-home>← All events</button><button data-go="${esc(x.id)}">Zoom to</button>${x.q ? `<a class="wd" href="https://www.wikidata.org/wiki/${esc(x.q)}" target="_blank" rel="noopener">Wikidata</a>` : ''}</div>
 <h2>${esc(x.name)}${x.lim ? '<span class="lim">limited recognition</span>' : ''}</h2>
 <p class="meta"><span class="sw" style="background:${colorOf(x)}"></span>${esc(REGIONS.find(r => r.id === x.reg).name)} · ${esc(span(x))}</p>
 ${x.note ? `<p>${esc(x.note)}</p>` : ''}
 ${x.began || x.ended ? `<h3>${x.began && x.ended ? 'Beginning and end' : x.began ? 'Beginning' : 'End'}</h3><ol class="ev be">${x.began ? `<li><span class="d">${esc(fmtD(x.s))}</span><span>${esc(x.began)}</span></li>` : ''}${x.ended ? `<li><span class="d">${esc(fmtD(x.e))}</span><span>${esc(x.ended)}</span></li>` : ''}</ol>` : ''}
 ${x.seg.length > 1 ? `<h3>Names</h3><ol class="ev">${x.seg.map((g, j) => `<li style="cursor:default"><span class="d">${j ? esc(fmtD(x.nm[j][0])) : esc(before)}</span><span>${esc(g.n)}</span></li>`).join('')}</ol>` : ''}
 <h3>Came from</h3>${from.length ? `<div class="lnk">${from.map(y => chip(y, x.a)).join('')}</div>` : `<p class="meta">${x.pre && !x.s ? 'Existed before ' + T0S : 'No predecessor state in this dataset'}</p>`}
 <h3>Led to</h3>${to.length ? `<div class="lnk">${to.map(y => chip(y, x.t.includes(y.id) ? end(x) : y.a)).join('')}</div>` : `<p class="meta">${x.b == null ? 'Still exists' : 'Dissolved'}</p>`}
 <h3>Events</h3>${evs.length ? `<ol class="ev">${evs.map(evRow).join('')}</ol>` : `<p class="meta">No named events yet.</p>`}`;
}
function renderEvent(e) {
  const xs = e.ids.map(i => ENT[i]);
  panel.innerHTML = `<div class="top"><button data-home>← All events</button><button data-goe="${esc(e.id)}">Zoom to</button></div>
 <h2>${esc(e.n)}</h2><p class="meta">${esc(fmtD(e.a))}${e.b ? ' – ' + esc(fmtD(e.b)) : ''}${e.aka ? ' · also: ' + esc(e.aka) : ''}</p>
 ${e.d ? `<p>${esc(e.d)}</p>` : ''}<h3>States involved</h3><div class="lnk">${xs.map(y => chip(y, e.ta)).join('')}</div>`;
}
panel.addEventListener('click', ev => {
  const b = ev.target.closest('[data-s],[data-e],[data-home],[data-go],[data-goe]'); if (!b) return;
  if (b.dataset.s) select({ type: 's', id: b.dataset.s }, true);
  else if (b.dataset.e) select({ type: 'e', id: b.dataset.e }, true);
  else if (b.dataset.go) goEntity(b.dataset.go);
  else if (b.dataset.goe) goEvent(b.dataset.goe);
  else select(null);
});

// ---------- search ----------
const q = document.getElementById('q'), res = document.getElementById('res');
let hits = [], hi = 0;
const IDX = [
  ...L.map(x => ({ o: x, type: 's', txt: [x.name, ...x.seg.map(g => g.n), x.aka].join(' | ').toLowerCase(), lbl: x.name, k: `State · ${x.s ? yrLbl(parseD(x.s)[0]) : 'pre-' + T0S}–${x.e ? yrLbl(parseD(x.e)[0]) : 'today'}` })),
  ...EVALL.map(e => ({ o: e, type: 'e', txt: [e.n, e.aka || ''].join(' | ').toLowerCase(), lbl: e.n, k: `${e.kind === 'rename' ? 'Rename' : 'Event'} · ${yrLbl(parseD(e.a)[0])}` })),
];
function search() {
  const s = q.value.trim().toLowerCase(); if (!s) { res.innerHTML = ''; hits = []; return; }
  hits = IDX.map(r => {
    const i = r.txt.indexOf(s); if (i < 0) return null;
    return { r, sc: (r.lbl.toLowerCase().startsWith(s) ? 0 : i === 0 || r.txt[i - 1] === ' ' || r.txt[i - 1] === '|' ? 1 : 2) + (r.type === 'e' && r.o.kind === 'rename' ? 0.5 : 0) };
  }).filter(Boolean).sort((a, b) => a.sc - b.sc || a.r.lbl.localeCompare(b.r.lbl)).slice(0, 12).map(h => h.r);
  hi = 0;
  res.innerHTML = hits.length ? hits.map((h, i) => `<li role="option" data-i="${i}" aria-selected="${i === hi}"><span>${esc(h.lbl)}</span><span class="k">${esc(h.k)}</span></li>`).join('') : `<li aria-disabled="true"><span class="k">No matches</span></li>`;
}
function pick(i) { const h = hits[i]; if (!h) return; res.innerHTML = ''; q.value = h.lbl; q.blur(); select({ type: h.type, id: h.o.id }, true); }
q.addEventListener('input', search);
q.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!hits.length) return; hi = (hi + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; [...res.children].forEach((li, i) => li.setAttribute('aria-selected', i === hi)); }
  else if (e.key === 'Enter') pick(hi);
  else if (e.key === 'Escape') { res.innerHTML = ''; q.blur(); }
});
res.addEventListener('pointerdown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pick(+li.dataset.i); } });
q.addEventListener('blur', () => setTimeout(() => res.innerHTML = '', 150));

// ---------- interaction ----------
function zoomX(f, px) { const t = T(px); v.ppy *= f; clamp(); v.x0 = t - px / v.ppy; clamp(); req(); }
function zoomY(f, py) {
  const c = py - AX + v.sy, it = rowAt(py) || ORDER.find(o => o.k === 'h'), t0 = top(it), frac = (c - t0) / hOf(it);
  v.rh *= f; clamp(); v.sy = top(it) + frac * hOf(it) - (py - AX); clamp(); req();
}
stage.addEventListener('wheel', e => {
  e.preventDefault(); anim = null;
  const r = stage.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, dx = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX;
  if (e.ctrlKey || e.metaKey) zoomX(Math.exp(-d * 0.01), px);
  else if (e.altKey) zoomY(Math.exp(-d * 0.004), py);
  else if (e.shiftKey) { v.x0 += (d || dx) / v.ppy; clamp(); req(); }
  else { v.x0 += dx / v.ppy; v.sy += d; clamp(); req(); }
}, { passive: false });
const P = new Map(); let drag = null, pinch = null;
stage.addEventListener('pointerdown', e => {
  if (e.target !== cv) return;
  cv.setPointerCapture(e.pointerId); anim = null; P.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (P.size === 1) drag = { x: e.clientX, y: e.clientY, x0: v.x0, sy: v.sy, moved: false };
  else if (P.size === 2) { const [a, b] = [...P.values()]; drag = null; pinch = { dx: Math.abs(a.x - b.x), dy: Math.abs(a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, v: { ...v } }; }
});
cv.addEventListener('pointermove', e => {
  const r = stage.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  if (P.has(e.pointerId)) P.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && P.size === 2) {
    const [a, b] = [...P.values()], cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top;
    Object.assign(v, pinch.v);
    const t = T(pinch.cx - r.left);
    if (pinch.dx > 40) { v.ppy = pinch.v.ppy * Math.abs(a.x - b.x) / pinch.dx; clamp(); }
    v.x0 = t - cx / v.ppy;
    if (pinch.dy > 40) {
      const py0 = pinch.cy - r.top, it = rowAt(py0) || ORDER[0], fr = (py0 - AX + v.sy - top(it)) / hOf(it);
      v.rh = pinch.v.rh * Math.abs(a.y - b.y) / pinch.dy; clamp(); v.sy = top(it) + fr * hOf(it) - (cy - AX);
    } else v.sy = pinch.v.sy - (cy - (pinch.cy - r.top));
    clamp(); req(); return;
  }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; stage.classList.add('drag'); }
    if (drag.moved) { v.x0 = drag.x0 - dx / v.ppy; v.sy = drag.sy - dy; clamp(); req(); tip.style.display = 'none'; }
    return;
  }
  const x = entAt(px, py); if (x !== hov) { hov = x; req(); }
  if (x && e.pointerType === 'mouse') {
    const t = T(px);
    tip.innerHTML = `<b>${esc(nameAt(x, t))}</b><br>${esc(span(x))}${x.lim ? '<br>Limited recognition' : ''}`;
    tip.style.display = 'block'; const tw = tip.offsetWidth; tip.style.left = Math.min(W - tw - 6, px + 14) + 'px'; tip.style.top = Math.min(H - 60, py + 14) + 'px';
  } else tip.style.display = 'none';
});
function up(e) {
  const r = stage.getBoundingClientRect();
  if (drag && !drag.moved && P.size === 1) { const x = entAt(e.clientX - r.left, e.clientY - r.top); select(x ? { type: 's', id: x.id } : null, false); }
  P.delete(e.pointerId); if (P.size < 2) pinch = null;
  if (P.size === 0) { drag = null; stage.classList.remove('drag'); }
  else if (P.size === 1) { const p = [...P.values()][0]; drag = { x: p.x, y: p.y, x0: v.x0, sy: v.sy, moved: true }; }
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { if (hov) { hov = null; req(); } tip.style.display = 'none'; });
const $ = id => document.getElementById(id);
$('zy+').onclick = () => zoomY(1.3, AX + (H - AX) / 2); $('zy-').onclick = () => zoomY(1 / 1.3, AX + (H - AX) / 2);
$('fit').onclick = () => animTo({ ppy: minP(), x0: T0 - 3, rh: CFG.rowHeight, sy: 0 });
$('ptog').onclick = () => panel.classList.toggle('min');
const foldBtn = $('fold');
foldBtn.setAttribute('aria-pressed', String(fold));
foldBtn.onclick = () => { fold = !fold; foldBtn.setAttribute('aria-pressed', String(fold)); try { localStorage.setItem('wst-fold', fold ? '1' : '0'); } catch {} req(); };
// Years navigator: a line for all the years the chart can show, with the span on screen highlighted. Drag either
// end of the highlight to change the first or last year shown, drag the highlight to slide both, click the line to
// centre the view there. It starts docked in the header; undocked it floats over the chart, where it can be dragged by
// its top bar and resized by its corner, and its button docks it again.
const nav = $('nav'), nbar = nav.querySelector('.bar'), ntrk = nav.querySelector('.trk'), nhl = nav.querySelector('.hl'), nrz = nav.querySelector('.rz');
const nhd = [...nav.querySelectorAll('.hd')], nlbl = $('navlbl'), navdk = $('navdk'), navdock = $('navdock');
const NA = T0 - 3, NB = NOW + 2;           // the same limits clamp() puts on the view
const nSpan = () => W / v.ppy, nMin = () => W / maxP();
// undocked, it starts in the bottom-left corner; position is a fraction of the free room, so it keeps its corner on resize
let nst = { docked: true, fx: 0, fy: 1, w: null };
try { Object.assign(nst, JSON.parse(localStorage.getItem('wst-nav')) || {}); } catch {}
const nSave = () => { try { localStorage.setItem('wst-nav', JSON.stringify(nst)); } catch {} };
const fmtY = (t, span) => {
  t = Math.min(NOW, Math.max(T0, t));
  if (span >= 8) return tLbl(Math.min(now.getFullYear(), Math.round(t)));
  const y = Math.floor(t), m = Math.min(11, Math.floor((t - y) * 12));
  return `${MON[m]} ${tLbl(y)}`;
};
function updNav() {
  const w = ntrk.clientWidth, a = v.x0, s = nSpan(), k = w / (NB - NA);
  nhl.style.left = (a - NA) * k + 'px'; nhl.style.width = Math.max(2, s * k) + 'px';
  nlbl.textContent = `${fmtY(a, s)} – ${fmtY(a + s, s)}`;
  nhd[0].setAttribute('aria-valuetext', fmtY(a, s)); nhd[1].setAttribute('aria-valuetext', fmtY(a + s, s));
}
function navTicks() {
  const w = ntrk.clientWidth; if (!w) return;
  ntrk.querySelectorAll('.tk,.bd').forEach(n => n.remove());
  const px = t => (t - NA) / (NB - NA) * w;
  let h = BANDS.map(b => `<div class="bd" style="left:${px(b.a)}px;width:${Math.max(1, px(b.b) - px(b.a))}px" title="${esc(b.n)}"></div>`).join('');
  const step = [10, 25, 50, 100, 200, 250, 500, 1000].find(s => s / (NB - NA) * w >= 46) || 1000;
  // 1 AD gets its own label where BC turns to AD; regular labels too close to it make way
  const ad1 = NA < 1 && NB > 1;
  for (const y of yearTicks(step, NA, NB)) if (!ad1 || Math.abs(px(y) - px(1)) >= 34) h += `<div class="tk" style="left:${px(y)}px">${tLbl(y).replace(/^AD /, '')}</div>`;
  if (ad1) h += `<div class="tk" style="left:${px(1)}px">1 AD</div>`;
  ntrk.insertAdjacentHTML('afterbegin', h);
}
function layoutNav() {
  if (nst.docked) { navTicks(); updNav(); return; }
  const sw = stage.clientWidth, sh = stage.clientHeight;
  nav.style.width = Math.max(180, Math.min(nst.w ?? Math.min(340, sw - 110), sw - 8)) + 'px'; // default leaves room for the phone Details button
  const fw = Math.max(0, sw - nav.offsetWidth - 8), fh = Math.max(0, sh - AX - nav.offsetHeight - 8);
  nav.style.left = 4 + nst.fx * fw + 'px'; nav.style.top = AX + 4 + nst.fy * fh + 'px';
  navTicks(); updNav();
}
function setDock(d) {
  nst.docked = d; nSave();
  (d ? navdock : stage).appendChild(nav); nav.classList.toggle('dk', d);
  if (d) nav.style.left = nav.style.top = nav.style.width = '';
  navdk.textContent = d ? 'Undock' : 'Dock';
  navdk.title = d ? 'Float the navigator over the chart' : 'Put the navigator back in the header';
  nbar.title = d ? '' : 'Drag to move';
  layoutNav();
}
// show years a..b (the caller keeps them inside NA..NB and at least nMin() apart)
function setSpan(a, b) { anim = null; v.ppy = W / (b - a); clamp(); v.x0 = a; clamp(); req(); }
const moveA = (d, a, b) => setSpan(Math.max(NA, Math.min(a + d, b - nMin())), b);
const moveB = (d, a, b) => setSpan(a, Math.min(NB, Math.max(b + d, a + nMin())));
let nd = null;
ntrk.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  e.preventDefault(); anim = null;
  const w = ntrk.clientWidth, r = ntrk.getBoundingClientRect();
  let kind = e.target.closest('.hd.a') ? 'a' : e.target.closest('.hd.b') ? 'b' : e.target.closest('.hl') ? 'm' : null;
  if (!kind) { v.x0 = NA + (e.clientX - r.left) / w * (NB - NA) - nSpan() / 2; clamp(); req(); kind = 'm'; }
  nd = { kind, x: e.clientX, a: v.x0, b: v.x0 + nSpan(), ypp: (NB - NA) / w };
  nhl.classList.toggle('drag', kind === 'm'); ntrk.setPointerCapture(e.pointerId);
});
ntrk.addEventListener('pointermove', e => {
  if (!nd) return;
  const d = (e.clientX - nd.x) * nd.ypp;
  if (nd.kind === 'm') { v.x0 = nd.a + d; clamp(); req(); }
  else if (nd.kind === 'a') moveA(d, nd.a, nd.b);
  else moveB(d, nd.a, nd.b);
});
const ndEnd = () => { nd = null; nhl.classList.remove('drag'); };
ntrk.addEventListener('pointerup', ndEnd); ntrk.addEventListener('pointercancel', ndEnd);
nhd.forEach((h, i) => h.addEventListener('keydown', e => {
  const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0;
  if (!dir) return;
  e.preventDefault(); e.stopPropagation();
  const a = v.x0, b = a + nSpan(), d = dir * Math.max(nMin(), (b - a) * (e.shiftKey ? 0.2 : 0.05));
  (i ? moveB : moveA)(d, a, b);
}));
// moving and resizing the box
let nm = null;
nbar.addEventListener('pointerdown', e => {
  if (e.button > 0 || nst.docked || e.target.closest('button')) return;
  e.preventDefault(); nm = { kind: 'move', x: e.clientX, y: e.clientY, l: nav.offsetLeft, t: nav.offsetTop }; nbar.setPointerCapture(e.pointerId);
});
nrz.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  e.preventDefault(); nm = { kind: 'size', x: e.clientX, w: nav.offsetWidth }; nrz.setPointerCapture(e.pointerId);
});
function nmMove(e) {
  if (!nm) return;
  const sw = stage.clientWidth, sh = stage.clientHeight;
  if (nm.kind === 'move') {
    const fw = Math.max(1, sw - nav.offsetWidth - 8), fh = Math.max(1, sh - AX - nav.offsetHeight - 8);
    nst.fx = Math.min(1, Math.max(0, (nm.l + e.clientX - nm.x - 4) / fw));
    nst.fy = Math.min(1, Math.max(0, (nm.t + e.clientY - nm.y - AX - 4) / fh));
  } else {
    // keep the left edge where it is while the width changes
    const l = nav.offsetLeft; nst.w = Math.max(180, Math.min(sw - l - 4, nm.w + e.clientX - nm.x));
    nav.style.width = nst.w + 'px'; const fw = sw - nst.w - 8; nst.fx = fw > 0 ? Math.min(1, (l - 4) / fw) : 0;
  }
  layoutNav();
}
const nmEnd = () => { if (nm) { nm = null; nSave(); } };
for (const el of [nbar, nrz]) { el.addEventListener('pointermove', nmMove); el.addEventListener('pointerup', nmEnd); el.addEventListener('pointercancel', nmEnd); }
navdk.onclick = () => setDock(!nst.docked);
new ResizeObserver(layoutNav).observe(stage); new ResizeObserver(() => { if (nst.docked) layoutNav(); }).observe(navdock);
document.addEventListener('keydown', e => {
  if (e.target === q) return;
  if (e.key === '+' || e.key === '=') zoomX(1.4, W / 2); else if (e.key === '-') zoomX(1 / 1.4, W / 2);
  else if (e.key === '/') { e.preventDefault(); q.focus(); } else if (e.key === '?') tour.open(0); else if (e.key === 'Escape') select(null);
});
const chips = $('chips');
chips.innerHTML = REGIONS.map(r => `<button data-r="${r.id}"><i style="background:${CFG.colors.light[r.id]}"></i>${esc(r.name)}</button>`).join('');
// Phones: a button at the start of the chips row hides the header (title, search, zoom) to give the chart room.
const htog = document.createElement('button'); htog.id = 'htog';
const setHead = hide => { $('app').classList.toggle('nohead', hide); htog.textContent = hide ? '▾' : '▴'; htog.setAttribute('aria-label', hide ? 'Show header' : 'Hide header'); htog.setAttribute('aria-expanded', String(!hide)); try { localStorage.setItem('wst-nohead', hide ? '1' : ''); } catch {} };
htog.onclick = () => setHead(!$('app').classList.contains('nohead'));
chips.prepend(htog);
let hid0 = false; try { hid0 = localStorage.getItem('wst-nohead') === '1'; } catch {}
setHead(hid0);
chips.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; const it = ORDER.find(o => o.k === 'h' && o.reg === b.dataset.r);
  // the header's place once the rows have fitted, even if they are still opening or closing
  const fs = foldTargets(v.x0, v.ppy); let u = 0; for (let j = 0; j < it.rb; j++) u += fs[j];
  animTo({ ...v, sy: it.hb * HB + u * v.rh }); });
function recolor() { theme(); chips.querySelectorAll('[data-r] i').forEach(i => i.style.background = col[i.parentNode.dataset.r]); req(); }
new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolor);

// ---------- tour ----------
// Four short steps shown on the first visit (not when the link opens a state or event), and again from the ? button
// or the ? key. Each step rings what it is about and puts a card beside it; on phones the card sits at the bottom.
const tour = (() => {
  const touch = matchMedia('(pointer: coarse)').matches, narrow = matchMedia('(max-width:820px)');
  const steps = [
    { el: () => stage, h: 'Every state since ' + T0S, p: [
      'Each line is a sovereign state, coloured by region, from the year it became independent to the year it ended. Lines join it to the states it split from or merged into, and a dashed line has limited recognition.',
      (touch ? 'Tap' : 'Click') + ' a line to see its history, names and links in the details panel.'] },
    { el: () => stage, h: 'Moving around', p: touch
      ? ['Drag to pan. Pinch sideways to zoom the years, or up and down to zoom the rows.', 'Show all zooms back out to everything.']
      : ['Drag to pan, and scroll to move up and down the rows.', 'Ctrl/⌘+scroll zooms the years and Alt+scroll zooms the rows (the Rows − + buttons do too). Show all zooms back out to everything.'] },
    { el: () => $('nav'), h: 'The years navigator', p: [
      'The line covers every year; the highlight is the part on screen. Drag either end of the highlight to change the first or last year shown, drag the highlight to slide it, or ' + (touch ? 'tap' : 'click') + ' the line to jump there.',
      'Undock floats it over the chart.'] },
    { el: () => $('q').parentNode, h: 'Search states and events', p: [
      'Type a state or an event, like the Velvet Divorce or the Unification of Italy, to jump straight to it. The region buttons below jump to each part of the world.',
      'The ? button shows this tour again.'] },
  ];
  let i = -1, ring = null, card = null, back = null;
  function place() {
    if (i < 0) return;
    const r = steps[i].el().getBoundingClientRect(), vw = innerWidth, vh = innerHeight, pad = 4;
    Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' });
    if (narrow.matches) { card.style.left = card.style.top = ''; return; }
    const cw = card.offsetWidth, ch = card.offsetHeight, gap = 12;
    let x, y;
    if (r.height > vh / 2) { x = r.left + (r.width - cw) / 2; y = r.top + Math.min(80, (r.height - ch) / 2); }   // the chart: card inside it, near the top
    else { x = r.left + (r.width - cw) / 2; y = r.bottom + pad + gap; if (y + ch > vh - 8) y = r.top - pad - gap - ch; }
    card.style.left = Math.max(8, Math.min(vw - cw - 8, x)) + 'px'; card.style.top = Math.max(8, Math.min(vh - ch - 8, y)) + 'px';
  }
  function show(n) {
    i = n; const st = steps[i], last = i === steps.length - 1;
    card.innerHTML = `<h2 id="ttl">${esc(st.h)}</h2>${st.p.map(t => `<p>${esc(t)}</p>`).join('')}<div class="tf"><span class="tn">${i + 1} of ${steps.length}</span>`
      + (last ? '' : '<button class="tskip">Skip</button>') + (i ? '<button class="tback">Back</button>' : '') + `<button class="tnext">${last ? 'Done' : 'Next'}</button></div>`;
    place(); card.querySelector('.tnext').focus();
  }
  function close() {
    if (i < 0) return; i = -1; ring.remove(); card.remove(); removeEventListener('resize', place); document.removeEventListener('keydown', key, true);
    if (back && back.isConnected) back.focus();
  }
  function key(e) {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); }
    else if (e.key === 'ArrowRight' && i < steps.length - 1) { e.stopPropagation(); show(i + 1); }
    else if (e.key === 'ArrowLeft' && i > 0) { e.stopPropagation(); show(i - 1); }
  }
  function open(n = 0) {
    try { localStorage.setItem('wst-tour', '1'); } catch {}
    if (narrow.matches && $('app').classList.contains('nohead')) setHead(false);   // steps 3 and 4 are in the header
    if (i >= 0) { show(n); return; }
    back = document.activeElement;
    ring = document.createElement('div'); ring.id = 'tring';
    card = document.createElement('div'); card.id = 'tcard'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-labelledby', 'ttl');
    card.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('tnext')) i === steps.length - 1 ? close() : show(i + 1);
      else if (b.classList.contains('tback')) show(i - 1); else if (b.classList.contains('tskip')) close(); });
    document.body.append(ring, card); addEventListener('resize', place); document.addEventListener('keydown', key, true);
    show(n);
  }
  $('tourbtn').onclick = () => open(0);
  return { open, auto() { let seen = false; try { seen = localStorage.getItem('wst-tour') === '1'; } catch {} if (!seen && !location.hash.slice(1) && !DEBUG) setTimeout(() => open(0), 600); } };
})();

// ---------- boot ----------
if (matchMedia('(max-width:820px)').matches) panel.classList.add('min');
theme(); recolor(); resize(); v.ppy = minP(); v.x0 = T0 - 3; clamp();
setDock(nst.docked !== false);
function fromHash() {
  const ps = decodeURIComponent(location.hash.slice(1)).split('&'), h = ps[0].includes('=') ? '' : ps.shift(), sid = h.slice(2).replace(/-/g, '_');
  const kv = Object.fromEntries(ps.map(p => { const i = p.indexOf('='); return [p.slice(0, i), p.slice(i + 1)]; }));
  const ys = (kv.y || '').split(',').map(Number), view = ys.length === 2 && ys.every(isFinite) && ys[1] > ys[0];
  const s = h.startsWith('s-') && ENT[sid] ? { type: 's', id: sid } : EVI[h] ? { type: 'e', id: h } : null;
  if (!view) { select(s, !!s); return; }
  anim = null; select(s, false);
  if (+kv.rh) v.rh = +kv.rh;
  v.ppy = W / (ys[1] - ys[0]); clamp(); v.x0 = ys[0]; clamp();
  placeRows(foldTargets(v.x0, v.ppy));     // the rows as they fit these years, so the top row lands where it was
  const [k, off] = (kv.top || '').split(','), an = k && ORDER.find(it => (it.k === 'h' || it.k === 'r') && rowKey(it) === k);
  v.sy = an ? top(an) + (+off || 0) * v.rh : 0; clamp(); req();
}
fromHash(); window.addEventListener('hashchange', fromHash); booted = true; queueHash();
tour.auto();
if (document.fonts) document.fonts.ready.then(req);
}
