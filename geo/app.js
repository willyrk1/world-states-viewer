// Places view. Reads GEO (geo/data.js and the other region files). Rows are today's countries; each row is coloured by who ruled that
// land, and neighbouring rows with the same ruler at the same time join into one block.
// Sections: helpers · model · columns & blocks · view · drawing · hit testing · panel · interaction · boot.
{
// ---------- helpers ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Years: dates are written as in the states view ('-753-04-21' is 21 April 753 BC); on the number line 1 BC is 0, 2 BC is -1.
const hy = y => y < 0 ? `${-y} BC` : y < 100 ? 'AD ' + y : String(y); // a historian's year as text: 753 BC, AD 9, 476
const yl = t => { const y = Math.floor(t + 1e-6); return hy(y <= 0 ? y - 1 : y); }; // a number-line year as text
const parseD = s => { s = String(s); const bc = s[0] === '-', p = (bc ? s.slice(1) : s).split('-').map(Number); if (bc) p[0] = -p[0]; return p; };
const fmtD = s => { if (!s) return ''; const p = parseD(s); return p.length === 3 ? `${p[2]} ${MON[p[1] - 1]} ${hy(p[0])}` : p.length === 2 ? `${MON[p[1] - 1]} ${hy(p[0])}` : hy(p[0]); };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FONT = 'Overpass, system-ui, sans-serif';
const now = new Date();
const NOW = now.getFullYear() + (now.getMonth() * 30.44 + now.getDate() - 1) / 365.25;
let T0, AX = 30, EPS = 1e-6;
const isDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
let pal;
function theme() {
  const dk = isDark();
  pal = { dk, bg: dk ? '#10161c' : '#ffffff', ink: dk ? '#e8edf1' : '#14202b', muted: dk ? '#9ba7b1' : '#56616b', grid: dk ? 'rgba(232,237,241,.08)' : 'rgba(20,32,43,.08)' };
  for (const h of Object.values(H)) {
    const s = h.s ?? 55;
    h.fill = dk ? `hsl(${h.hue} ${s * .6}% 30%)` : `hsl(${h.hue} ${s}% 84%)`;
    h.strong = dk ? `hsl(${h.hue} ${Math.max(s, 25) * .8}% 62%)` : `hsl(${h.hue} ${Math.max(s, 25)}% 40%)`;
  }
  hatch = {};
}

// ---------- model, columns & blocks (geo/layout.js) ----------
// Rows with h > 1 in geo/data.js are shown in detail, with their small states as lanes (the default), or all in brief,
// one row each, by one switch in the header. ?brief in the URL opens the brief view; switching re-runs the layout.
// One region at a time (?r=af; Europe by default): its rows are laid out, but search covers every region.
const Q = new URLSearchParams(location.search);
// Each region starts with its earliest state (REG.start, a historian's year: -3100 is 3100 BC).
const REG = GEO.regions.find(r => r.id === Q.get('r')) || GEO.regions[0], RV = { ...GEO, startYear: REG.start, places: REG.places };
const astro = y => y < 0 ? y + 1 : y;
T0 = astro(REG.start);
let OPEN = Q.has('brief') ? new Set() : 'all';
let L, H, P, PH, pick, nameAt, ofAt, stAt, segAt, COLS, BLK, COMPS;
function relayout() { L = geoLayout(RV, NOW, OPEN); ({ H, P, PH, pick, nameAt, ofAt, stAt, segAt, COLS, BLK, COMPS } = L); }
relayout();
// ?debug: show the fragmentation score (see geo/score.mjs) and list the split-off stacks in the console
const DEBUG = new URLSearchParams(location.search).has('debug');
if (DEBUG) for (const sp of L.SPLITS) if (sp.cost >= .5)
  console.log(`${Math.round(sp.cost)} row-years: ${sp.h.id} ${Math.floor(sp.a)}–${Math.floor(sp.b)} in ${sp.rows.map(r => P[r].name).join(', ')}`);

// ---------- view ----------
const cv = document.getElementById('cv'), ctx = cv.getContext('2d'), stage = document.getElementById('stage');
const tip = document.getElementById('tip'), panel = document.getElementById('panel');
const v = { x0: T0, ppy: 4, rh: 30, sy: 0 };
let W = 0, HT = 0, LW = 170, hatch = {}, sel = null, hov = null, raf = 0, booted = false, hashTimer = 0;
const chartW = () => W - LW;
const minP = () => chartW() / (NOW - T0 + 4);
const xOf = t => LW + (t - v.x0) * v.ppy;
const tOf = x => v.x0 + (x - LW) / v.ppy;
const yOf = r => AX + r * v.rh - v.sy;
function clamp() {
  v.ppy = Math.min(Math.max(v.ppy, minP()), 400);
  const span = chartW() / v.ppy;
  v.x0 = Math.min(Math.max(v.x0, T0 - 2), NOW + 2 - span);
  v.sy = Math.min(Math.max(v.sy, 0), Math.max(0, PH * v.rh + 24 - (HT - AX)));
}
function resize() {
  const r = stage.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  W = r.width; HT = r.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(HT * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = `600 13px ${FONT}`;
  LW = Math.min(Math.max(...P.map(p => ctx.measureText(p.name).width)) + 26, W * .4);
  clamp(); req();
}
const req = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); queueHash(); };
function zoomX(f, cx = LW + chartW() / 2) { const t = tOf(cx); v.ppy *= f; clamp(); v.x0 = t - (cx - LW) / v.ppy; clamp(); req(); }
function zoomY(f) { const r = (v.sy + (HT - AX) / 2) / v.rh; v.rh = Math.min(Math.max(v.rh * f, 12), 72); v.sy = r * v.rh - (HT - AX) / 2; clamp(); req(); }
function fitAll() { v.rh = Math.min(Math.max((HT - AX - 24) / PH, 18), 44); v.sy = 0; v.ppy = minP(); v.x0 = T0 - 2; clamp(); req(); }

// ---------- drawing ----------
function hatchOf(o) {
  if (hatch[o]) return hatch[o];
  const c = document.createElement('canvas'); c.width = c.height = 8;
  const g = c.getContext('2d');
  g.strokeStyle = H[o].strong; g.globalAlpha = pal.dk ? .5 : .45; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(-2, 10); g.lineTo(10, -2); g.moveTo(6, 10); g.lineTo(10, 6); g.moveTo(-2, 2); g.lineTo(2, -2); g.stroke();
  return hatch[o] = ctx.createPattern(c, 'repeat');
}
function tickStep() { const want = 90 / v.ppy; for (const s of [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000]) if (s >= want) return s; return 1000; }
const dimmed = b => sel?.type === 'h' && b.h.id !== sel.id;
// One line around the area a set of rectangles covers (a ruler's lanes in a row, {a, b, y0, y1} in years and rows):
// every rectangle edge less the parts another rectangle shares, stroked inside the area only.
function outline(rs, w) {
  if (!rs.length) return;
  const E = 1e-6, cut = (ivs, lo, hi) => ivs.flatMap(([p, q]) => hi <= p + E || lo >= q - E ? [[p, q]] : [...(lo > p + E ? [[p, lo]] : []), ...(hi < q - E ? [[hi, q]] : [])]);
  const path = new Path2D();
  for (const r of rs) {
    // left and right edges, less where a rectangle before or after touches them
    for (const [x, other] of [[r.a, 'b'], [r.b, 'a']]) {
      let ivs = [[r.y0, r.y1]];
      for (const s of rs) if (s !== r && Math.abs(s[other] - x) < 1e-9) ivs = cut(ivs, s.y0, s.y1);
      for (const [p, q] of ivs) { path.moveTo(xOf(x), yOf(p)); path.lineTo(xOf(x), yOf(q)); }
    }
    // top and bottom edges, less where a rectangle above or below touches them
    for (const [y, other] of [[r.y0, 'y1'], [r.y1, 'y0']]) {
      let ivs = [[r.a, r.b]];
      for (const s of rs) if (s !== r && Math.abs(s[other] - y) < E) ivs = cut(ivs, s.a, s.b);
      for (const [p, q] of ivs) { path.moveTo(xOf(p), yOf(y)); path.lineTo(xOf(q), yOf(y)); }
    }
  }
  const area = new Path2D(); for (const r of rs) area.rect(xOf(r.a), yOf(r.y0), xOf(r.b) - xOf(r.a), (r.y1 - r.y0) * v.rh);
  ctx.save(); ctx.clip(area); ctx.lineWidth = w * 2; ctx.stroke(path); ctx.restore();
}
// a ruler's lanes in each period of a row (seg indices a..b), joined across periods where they stay at the same height
function laneRects(p, id, a = 0, b = p.seg.length - 1) {
  const rs = [];
  for (let k = a; k <= b; k++) { const g = p.seg[k]; for (const l of lanesOf(p, g)) {
    if (l.id !== id) continue;
    const r = rs.find(q => q.b === g.a && Math.abs(q.y0 - l.y0) < 1e-6 && Math.abs(q.y1 - l.y1) < 1e-6);
    if (r) { r.b = g.b; r.kb = k; } else rs.push({ a: g.a, b: g.b, y0: l.y0, y1: l.y1, ka: k, kb: k });
  } }
  return rs;
}
function draw() {
  const t0 = tOf(LW), t1 = tOf(W);
  ctx.clearRect(0, 0, W, HT);
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, HT);
  ctx.save(); ctx.beginPath(); ctx.rect(LW, AX, W - LW, HT - AX); ctx.clip();
  // blocks
  for (const b of BLK) {
    if (b.b < t0 || b.a > t1) continue;
    const x = xOf(b.a), w = xOf(b.b) - x, y = yOf(b.y0), h = (b.y1 - b.y0) * v.rh;
    if (y > HT || y + h < AX) continue;
    ctx.globalAlpha = dimmed(b) ? .28 : 1;
    ctx.fillStyle = b.h.fill; ctx.fillRect(x, y, w, h);
    if (b.of) { ctx.fillStyle = hatchOf(b.of); ctx.fillRect(x, y, w, h); }
  }
  ctx.globalAlpha = 1;
  // faint row lines, so rows can be followed through a merged block
  ctx.strokeStyle = pal.grid; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 1; i < P.length; i++) { const y = Math.round(yOf(P[i].y)) + .5; ctx.moveTo(LW, y); ctx.lineTo(W, y); }
  ctx.stroke();
  // borders between different rulers (a gap in the background colour); a thin line where only the name or status changes
  const thick = new Path2D(), thin = new Path2D();
  COLS.forEach((c, k) => {
    if (c.b < t0 || c.a > t1) return;
    const x0 = xOf(c.a), x1 = xOf(c.b);
    for (let j = 1; j < c.runs.length; j++) {
      const r = c.runs[j], q = c.runs[j - 1];
      if (Math.abs(q.y1 - r.y0) > EPS) continue;
      const y = yOf(r.y0);
      (q.h === r.h ? thin : thick).moveTo(x0, y); (q.h === r.h ? thin : thick).lineTo(x1, y);
    }
    if (k === 0) return;
    const pr = COLS[k - 1].runs, cu = c.runs, ys = [...new Set([...pr, ...cu].flatMap(r => [r.y0, r.y1]))].sort((a, b) => a - b);
    for (let j = 0; j < ys.length - 1; j++) {
      const m = (ys[j] + ys[j + 1]) / 2;
      const p = pr.find(r => r.y0 <= m && m < r.y1), q = cu.find(r => r.y0 <= m && m < r.y1);
      if (!p || !q || p.key === q.key) continue;
      const path = p.h === q.h ? thin : thick;
      path.moveTo(x0, yOf(ys[j])); path.lineTo(x0, yOf(ys[j + 1]));
    }
  });
  ctx.strokeStyle = pal.bg; ctx.lineWidth = 2.5; ctx.stroke(thick);
  ctx.strokeStyle = pal.muted; ctx.globalAlpha = .55; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.stroke(thin); ctx.setLineDash([]); ctx.globalAlpha = 1;
  // labels: one per component, in the visible part of its biggest visible block
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const top = AX, bot = HT;
  // (biggest visible block first; the full name, then the short one, at falling sizes; the first that fits wins)
  for (const list of Object.values(COMPS)) {
    const cand = [];
    for (const { b, a, e, y0: r0, y1: r1 } of list.rects) {
      const x0 = Math.max(xOf(a), LW), x1 = Math.min(xOf(e), W), y0 = Math.max(yOf(r0), top), y1 = Math.min(yOf(r1), bot);
      if (x1 - x0 > 20 && y1 - y0 >= 13) cand.push({ b, x0, x1, y0, y1, ar: (x1 - x0) * (y1 - y0) });
    }
    cand.sort((p, q) => q.ar - p.ar);
    let done = false;
    for (const { b, x0, x1, y0, y1 } of cand.slice(0, 6)) {
      const w = x1 - x0 - 8, h = y1 - y0, wt = b.y1 - b.y0 > 1.5 ? 800 : 600;
      const texts = [...new Set([b.name, b.short, b.tiny].filter(Boolean))];
      for (let fs = Math.min(15, Math.max(11, h * .45)); fs >= 10.5 && !done; fs -= 1.5) {
        ctx.font = `${wt} ${fs}px ${FONT}`;
        const txt = texts.find(s => ctx.measureText(s).width <= w);
        if (!txt) continue;
        ctx.globalAlpha = dimmed(b) ? .35 : 1;
        if (b.of) { const m = ctx.measureText(txt).width; ctx.fillStyle = b.h.fill; ctx.fillRect((x0 + x1) / 2 - m / 2 - 4, (y0 + y1) / 2 - fs * .65, m + 8, fs * 1.3); }
        ctx.fillStyle = pal.ink; ctx.fillText(txt, (x0 + x1) / 2, (y0 + y1) / 2 + 1);
        done = true;
      }
      if (done) break;
    }
  }
  ctx.globalAlpha = 1;
  // selected place: outline its row; hovered cell
  if (sel?.type === 'p' || sel?.type === 'b') { ctx.strokeStyle = pal.ink; ctx.lineWidth = 2; ctx.strokeRect(LW - 1, yOf(P[sel.i].y) + 1, W - LW + 2, P[sel.i].h * v.rh - 2); }
  if (sel?.type === 'b') {
    const p = P[sel.i], gs = boxOf(p, sel.id, sel.t);
    ctx.strokeStyle = pal.ink;
    if (gs) outline(laneRects(p, sel.id, p.seg.indexOf(gs[0]), p.seg.indexOf(gs[gs.length - 1])), 2);
  }
  if (hov) { ctx.strokeStyle = pal.ink; outline(hov.run.parts, 1.5); }
  ctx.restore();
  // row labels
  ctx.save(); ctx.beginPath(); ctx.rect(0, AX, LW, HT - AX); ctx.clip();
  ctx.fillStyle = pal.bg; ctx.fillRect(0, AX, LW, HT - AX);
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (const p of P) {
    const y = yOf(p.y) + (p.h - 1) * v.rh / 2;
    if (y > HT || y + p.h * v.rh < AX) continue;
    const on = (sel?.type === 'p' || sel?.type === 'b') && sel.i === p.i;
    ctx.font = `${on ? 800 : 600} ${Math.min(13, Math.max(10, v.rh * .5))}px ${FONT}`;
    ctx.fillStyle = on ? pal.ink : pal.muted; ctx.fillText(p.name, LW - 12, y + v.rh / 2 + 1);
  }
  ctx.restore();
  // axis
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, AX);
  ctx.strokeStyle = pal.grid; ctx.beginPath(); ctx.moveTo(0, AX - .5); ctx.lineTo(W, AX - .5); ctx.stroke();
  const st = tickStep();
  ctx.font = `600 12px ${FONT}`; ctx.fillStyle = pal.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let y = Math.ceil((t0 - 1) / st) * st; y <= t1; y += st) { // ticks at round historians' years (100 BC, not 99 BC)
    if (y === 0) continue;
    const x = xOf(astro(y)); if (x < LW + 14) continue;
    ctx.fillText(hy(y), x, AX / 2 + 1);
    ctx.fillRect(x - .5, AX - 6, 1, 6);
  }
  updNav();
  if (DEBUG) { ctx.font = `800 12px ${FONT}`; ctx.textAlign = 'left'; ctx.fillStyle = '#c0392b'; ctx.fillText(`score ${L.score} · ${L.splits} split-off stacks`, 8, AX / 2 + 1); }
}

// ---------- detail ----------
const xb = document.getElementById('xall');
function syncOpen() {
  const on = OPEN === 'all', u = new URL(location.href);
  u.searchParams.delete('detail'); if (on) u.searchParams.delete('brief'); else u.searchParams.set('brief', '');
  const q = u.searchParams.toString().replace(/=(?=&|$)/g, ''); // ?brief and ?debug, without '='
  history.replaceState(history.state, '', u.pathname + (q ? '?' + q : '') + u.hash);
  xb.textContent = on ? 'Collapse rows' : 'Expand rows';
  xb.title = on ? 'Show every country as one row; Germany, Italy, Poland and Ukraine fold their smaller states into one' : 'Make every row with more than one ruler taller; Germany, Italy, Poland and Ukraine also show their smaller states';
}
// switch every expandable row at once, keeping the row in the middle of the view where it was
function setDetail(on) {
  const mid = (v.sy + (HT - AX) / 2) / v.rh, p = placeAt(mid), off = p ? mid - p.y : 0;
  OPEN = on ? 'all' : new Set(); relayout(); hov = null; tip.style.display = 'none';
  if (p) v.sy = (P[p.i].y + Math.min(off, P[p.i].h)) * v.rh - (HT - AX) / 2;
  clamp(); syncOpen(); select(sel);
}
xb.onclick = () => setDetail(OPEN !== 'all');

// ---------- hit testing ----------
const placeAt = r => P.find(p => r >= p.y && r < p.y + p.h);
function hit(mx, my) {
  if (mx < LW || my < AX) return null;
  const r = (my - AX + v.sy) / v.rh, p = placeAt(r);
  if (!p) return null;
  const t = tOf(mx); if (t < T0 || t > NOW) return null;
  const g = segAt(p, t);
  const ls = lanesOf(p, g), l = ls.find(l => r < l.y1) || ls[ls.length - 1];
  return { p, g, h: H[l.id], w: l.w, y0: l.y0, y1: l.y1, t, run: runOf(p, g, l.id, l.y0, l.y1) };
}
// a period's lanes as drawn: touching lanes of the same ruler (Prussia's annexations of 1866) count as one
function lanesOf(p, g) {
  const out = []; let y = p.y;
  g.hs.forEach(([id, w], k) => { const z = y + g.lh[k], q = out[out.length - 1]; if (q && q.id === id) { q.y1 = z; q.w += w; } else out.push({ id, w, y0: y, y1: z }); y = z; });
  return out;
}
// the block as drawn: the ruler's lanes in this row that join up with the hovered one, through time and across
// lanes that step up or down, whatever else changed in the row
function runOf(p, g, id, y0, y1) {
  const rs = laneRects(p, id), k = p.seg.indexOf(g);
  const touch = (r, s) => (Math.abs(r.b - s.a) < 1e-9 || Math.abs(s.b - r.a) < 1e-9) && r.y0 < s.y1 - 1e-6 && r.y1 > s.y0 + 1e-6;
  const start = rs.find(r => r.ka <= k && k <= r.kb && Math.abs(r.y0 - y0) < 1e-6), parts = [start], todo = [start];
  while (todo.length) { const r = todo.pop(); for (const s of rs) if (!parts.includes(s) && touch(r, s)) { parts.push(s); todo.push(s); } }
  const ka = Math.min(...parts.map(r => r.ka)), kb = Math.max(...parts.map(r => r.kb));
  return { a: p.seg[ka].a, b: p.seg[kb].b, s: p.seg[ka].s, e: p.seg[kb].e, parts };
}
const pct = w => `${Math.round(w * 100)}%`;
const span = g => `${g.s ? fmtD(g.s) : yl(T0)} – ${g.e ? fmtD(g.e) : 'today'}`;
const label = (h, t) => { const o = ofAt(h, t); return esc(nameAt(h, t)) + (o ? ` <span class="note">(under ${esc(nameAt(H[o], t))})</span>` : ''); };
// every name (and overlord) a ruler had during a period, in order, each change with its year:
// 'Holy Roman Empire states → 1806 Confederation of the Rhine → ...'
const labelSpan = (h, g) => {
  const ts = [g.a, ...h.nm.map(x => x[0]), ...h.vr.flatMap(x => [x[0], x[1]])].filter(t => t >= g.a && t < g.b - 1e-6).sort((p, q) => p - q);
  const steps = ts.map(t => [t, label(h, t)]).filter((x, i, a) => i === 0 || x[1] !== a[i - 1][1]);
  return `<span>${steps.map(([t, x], i) => i ? `→ <span class="yr">${yl(t)}</span> ${x}` : x).join(' ')}</span>`;
};

// ---------- panel ----------
const sw = h => `<i class="sw" style="background:${h.fill};box-shadow:inset 0 0 0 1px ${h.strong}"></i>`;
const tmid = g => (g.a + g.b) / 2;
// breadcrumb: Key › Germany › Saxony; the last step is the page shown
const crumb = (...xs) => `<nav class="crumb"><button data-x="intro">Key</button>${xs.map(x => ` <span>›</span> ${x}`).join('')}</nav>`;
// a clicked box: the periods of place p, around time t, in which ruler id held some of its land without a break
function boxOf(p, id, t) {
  const has = g => g.hs.some(x => x[0] === id); let a = p.seg.indexOf(segAt(p, t)), b = a;
  if (a < 0 || !has(p.seg[a])) return null;
  while (a > 0 && has(p.seg[a - 1])) a--;
  while (b < p.seg.length - 1 && has(p.seg[b + 1])) b++;
  return p.seg.slice(a, b + 1);
}
function intro() {
  const ex = (style, txt) => `<i style="${style}"></i><span>${txt}</span>`;
  const y = H.yu, o = H.ott, s = H.srb;
  panel.innerHTML = `<h2>${esc(REG.title)}</h2>
<p>Each row is one of today’s countries. Its colour shows who ruled that land at the time, so where neighbouring rows share a ruler they join into one block: Yugoslavia is one block across seven rows that splits into today’s seven states.</p>
<div class="key">
${ex(`background:${y.fill}`, 'Held by one state')}
${ex(`background:linear-gradient(${o.fill} 0 50%,${pal.bg} 50% 54%,${s.fill} 54%)`, 'Split: a second ruler held over about a quarter of the land; lanes are sized by rough share')}
${ex(`background:repeating-linear-gradient(135deg,${s.fill} 0 4px,${o.strong} 4px 6px)`, 'Hatched: a vassal, autonomous or puppet state, striped in its overlord’s colour')}
${ex(`background:linear-gradient(90deg,${H.hab.fill} 0 48%,${pal.muted} 48% 52%,${H.hab.fill} 52%)`, 'Dashed line: same state, new name or status')}
</div>
<p class="note">Rows with more than one ruler are drawn taller, so their lanes are easier to read${P.some(p => p.dx) ? `; ${P.filter(p => p.dx).map(p => esc(p.name)).join(', ').replace(/, ([^,]*)$/, ' and $1')} also show their smaller states as lanes of their own` : ''}. <b>Collapse rows</b> shows every country as one row.</p>
<p class="note">Click a block for that ruler’s time in that country, and a country’s name for its whole history. Drag to pan; the years navigator at the top picks the years shown (drag its ends or slide it), and Ctrl + scroll or + and − zoom them.</p>
<p class="note">${P.length} countries in this region since ${yl(T0)}; pick another region at the top, or search them all. Shares are rough estimates of today’s area, and wartime occupations are shown as the occupier.</p>`;
}
function showPlace(p, at) {
  const cur = at ? segAt(p, at) : null;
  const tg = p.x ? `<button data-tog="1">${p.open ? 'Collapse rows' : 'Expand rows'}</button>` : '';
  panel.innerHTML = `<div class="top">${crumb(`<b>${esc(p.name)}</b>`)}${tg}</div><h2>${esc(p.name)}</h2><p class="meta">Who ruled the land of today’s ${esc(p.name)}${p.x ? (p.open ? ', in detail' : ', in brief') : ''}</p>
<ol class="per">${p.seg.map(g => `<li class="${g === cur ? 'on' : ''}"><span class="d">${span(g)}</span><div><div class="hs">${g.hs.map(([hid, w]) => `<button data-h="${hid}" data-i="${p.i}" data-t="${tmid(g)}">${sw(H[hid])}${labelSpan(H[hid], g)}${g.hs.length > 1 ? ` <span class="note">${pct(w)}</span>` : ''}</button>`).join('')}</div>${g.note ? `<p>${esc(g.note)}</p>` : ''}</div></li>`).join('')}</ol>`;
}
function showHolder(h, at) {
  const held = [];
  for (const p of P) { // periods in a row where its share stays the same run together, whatever else changed there
    let q = null;
    for (const g of p.seg) {
      const w = g.hs.reduce((n, [x, s]) => n + (x === h.id ? s : 0), 0);
      if (!w) { q = null; continue; }
      if (q && Math.abs(q.w - w) < 1e-9) { q.g = { ...q.g, b: g.b, e: g.e }; continue; }
      held.push(q = { p, g: { a: g.a, b: g.b, s: g.s, e: g.e }, w });
    }
  }
  held.sort((a, b) => a.g.a - b.g.a || a.p.i - b.p.i);
  const st = stAt(h, at ?? NOW), names = h.nm.map(n => n[1]);
  panel.innerHTML = `<div class="top">${crumb(`<b>${esc(nameAt(h, at ?? NOW))}</b>`)}${st ? `<a href="index.html#s-${st.replace(/_/g, '-')}">Open in the states view</a>` : ''}</div>
<h2>${esc(nameAt(h, at ?? NOW))}</h2>${names.length > 1 ? `<p class="meta">${names.map(esc).join(' → ')}</p>` : ''}${h.note ? `<p class="note">${esc(h.note)}</p>` : ''}
${h.vr.length ? `<p class="note">${h.vr.map(([a, b, o]) => `Under ${esc(H[o].name)} ${a > -1e9 ? Math.floor(a) : ''}–${b < 1e9 ? Math.floor(b) : ''}`).join('; ')}.</p>` : ''}
<h3>Land of today’s countries it held</h3>
<ol class="per">${held.map(({ p, g, w }) => `<li><span class="d">${span(g).replace(' – ', '–')}</span><div><button class="pl" data-h="${h.id}" data-i="${p.i}" data-t="${tmid(g)}" style="min-height:26px;border-radius:13px;font-size:14px">${esc(p.name)}${w < 1 ? ` <span class="note">${pct(w)}</span>` : ''}</button></div></li>`).join('')}</ol>`;
}
function showBox(p, id, t) {
  const h = H[id], gs = boxOf(p, id, t), cur = segAt(p, t), nm = esc(nameAt(h, t));
  const all = { a: gs[0].a, b: gs[gs.length - 1].b, s: gs[0].s, e: gs[gs.length - 1].e }, names = labelSpan(h, all);
  const share = g => g.hs.reduce((n, [x, w]) => n + (x === id ? w : 0), 0);
  // a period's note is written for the whole row: keep it when this ruler held all of it, or when the note names the ruler
  const words = [...new Set([h.name, h.short, ...h.nm.flatMap(x => [x[1], x[2]])].filter(Boolean))];
  const note = g => g.note && (g.hs.length === 1 || words.some(w => g.note.includes(w))) ? g.note : '';
  const items = []; // periods with the same share and no note of their own run together
  // the first period's note tells how this ruler came in, and the next period's how it left: both concern it, so always show them
  for (const g of gs) { const q = items[items.length - 1], n = g === gs[0] ? g.note : note(g); if (q && !q.note && !n && share(q.g[0]) === share(g)) q.g.push(g); else items.push({ g: [g], note: n }); }
  const nx = p.seg[p.seg.indexOf(gs[gs.length - 1]) + 1];
  const sp = gg => span({ s: gg[0].s, e: gg[gg.length - 1].e });
  panel.innerHTML = `<div class="top">${crumb(`<button data-p="${p.i}" data-t="${t}">${esc(p.name)}</button>`, `<b>${nm}</b>`)}</div>
<h2>${nm}</h2><p class="meta">In the land of today’s ${esc(p.name)}, ${span(all)}</p>${names !== nm ? `<p class="note">${names}</p>` : ''}
<ol class="per">${items.map(({ g, note }) => `<li class="${g.includes(cur) ? 'on' : ''}"><span class="d">${sp(g)}${share(g[0]) < 1 ? ` · ${pct(share(g[0]))} of the land` : ''}</span>${note ? `<p>${esc(note)}</p>` : ''}</li>`).join('')}${nx?.note ? `<li><span class="d">Ended ${fmtD(nx.s)}</span><p>${esc(nx.note)}</p></li>` : ''}</ol>
<p class="hs"><button data-h="${id}" data-t="${t}">${sw(h)}Everywhere ${nm} ruled</button></p>`;
}
function select(s) {
  sel = s;
  if (!s) intro();
  else if (s.type === 'b' && !boxOf(P[s.i], s.id, s.t)) return select({ type: 'p', i: s.i, t: s.t }); // folded away by Collapse rows
  else if (s.type === 'b') showBox(P[s.i], s.id, s.t);
  else if (s.type === 'p') showPlace(P[s.i], s.t);
  else showHolder(H[s.id], s.t);
  req();
}
panel.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.x === 'intro') select(null);
  else if (b.dataset.tog) setDetail(OPEN !== 'all');
  else if (b.dataset.h && b.dataset.i) { const i = +b.dataset.i, t = +b.dataset.t; select({ type: 'b', i, id: b.dataset.h, t }); reveal(i, t); }
  else if (b.dataset.h) select({ type: 'h', id: b.dataset.h, t: +b.dataset.t });
  else if (b.dataset.p) { const i = +b.dataset.p, t = +b.dataset.t; select({ type: 'p', i, t }); reveal(i, t); }
});
function reveal(i, t) {
  const p = P[i], y = yOf(p.y); if (y < AX || y + p.h * v.rh > HT) { v.sy = (p.y + p.h / 2) * v.rh - (HT - AX) / 2; }
  const x = xOf(t); if (x < LW || x > W) v.x0 = t - chartW() / v.ppy / 2;
  clamp(); req();
}

// ---------- search ----------
// Countries, rulers (by any of their names) and the events in each country's notes, as in the states view's search.
const q = document.getElementById('q'), res = document.getElementById('res');
let hits = [], hi = 0;
const yr = (d, t0 = T0) => { if (!d) return t0; const [y, m = 1, dd = 1] = parseD(d); return astro(y) + (m - 1) / 12 + (dd - 1) / 365.25; };
const IDX = (() => {
  const out = [], held = {};
  // rows of other regions are found by id and open that region's page (see go())
  for (const R of GEO.regions) R.places.forEach((p, i) => {
    const far = R !== REG ? { r: R.id, pid: p.id } : {}, rk = R !== REG ? ` · ${R.title}` : '';
    out.push({ type: 'p', i, ...far, t: null, txt: p.name.toLowerCase(), lbl: p.name, k: 'Country' + rk });
    p.t.forEach(([d, hs, note], k) => {
      const R0 = astro(R.start), a = Math.max(yr(d, R0), R0), b = k + 1 < p.t.length ? yr(p.t[k + 1][0]) : NOW;
      for (const id of typeof hs === 'string' ? [hs] : hs.map(x => x[0])) {
        // shown at the first place it ruled, in this region if it ruled here
        const r = held[id] ??= { a, b, at: null }, c = { i, a, here: R === REG, ...far };
        r.a = Math.min(r.a, a); r.b = Math.max(r.b, b);
        if (!r.at || (c.here && !r.at.here) || (c.here === r.at.here && a < r.at.a)) r.at = c;
      }
      if (note) out.push({ type: 'e', i, ...far, t: Math.min(a + .01, NOW), txt: note.toLowerCase(), note, lbl: note, k: `${p.name} · ${d ? hy(parseD(d)[0]) : yl(R0)}${rk}` });
    });
  });
  for (const [id, r] of Object.entries(held)) {
    // one entry per name, so "Sardinia" finds the Kingdom of Sardinia, shown as it was then, not as today's Italy
    const h = GEO.holders[id], seen = new Set(), yrs = (a, b) => `Ruler · ${Math.floor(a)}–${b >= NOW - .01 ? 'today' : Math.floor(b)}`;
    const n = h.n || [[null, h.name]];
    const ns = n.map(([d, ...xs], j) => { const a = Math.max(yr(d), r.a), b = Math.min(j + 1 < n.length ? yr(n[j + 1][0]) : NOW, r.b); return [a, b, xs.filter(Boolean)]; }).filter(([a, b]) => b > a);
    if (!ns.some(([, , xs]) => xs.includes(h.name))) ns.push([r.a, r.b, [h.name, h.short].filter(Boolean)]);
    for (const [a, b, xs] of ns) {
      const all = xs.filter(x => !seen.has(x)); all.forEach(x => seen.add(x)); if (!all.length) continue;
      out.push({ type: 'h', id, i: r.at.i, r: r.at.r, pid: r.at.pid, t: Math.min(a + .01, NOW), txt: all.join(' | ').toLowerCase(), lbl: xs[0], k: yrs(a, b) });
    }
  }
  return out;
})();
// an event's label: the words around the match, with the match in bold
function excerpt(r, s) {
  const i = r.txt.indexOf(s), a = Math.max(0, r.note.lastIndexOf(' ', Math.max(0, i - 30)) + 1), b = r.note.indexOf(' ', Math.min(r.note.length, i + s.length + 40));
  const e = b < 0 ? r.note.length : b;
  return `${a > 0 ? '…' : ''}${esc(r.note.slice(a, i))}<mark>${esc(r.note.slice(i, i + s.length))}</mark>${esc(r.note.slice(i + s.length, e))}${e < r.note.length ? '…' : ''}`;
}
function search() {
  const s = q.value.trim().toLowerCase(); if (!s) { res.innerHTML = ''; hits = []; return; }
  hits = IDX.map(r => {
    const i = r.txt.indexOf(s); if (i < 0) return null;
    return { r, sc: (r.type === 'e' ? 3 : 0) + (r.lbl.toLowerCase().startsWith(s) ? 0 : i === 0 || /[ |(–-]/.test(r.txt[i - 1]) ? 1 : 2) };
  }).filter(Boolean).sort((a, b) => a.sc - b.sc || (a.r.type === 'e' ? a.r.t - b.r.t : a.r.lbl.localeCompare(b.r.lbl))).slice(0, 12).map(h => h.r);
  hi = 0;
  res.innerHTML = hits.length ? hits.map((h, i) => `<li role="option" data-i="${i}" aria-selected="${i === hi}"><span>${h.type === 'e' ? excerpt(h, s) : esc(h.lbl)}</span><span class="k">${esc(h.k)}</span></li>`).join('') : `<li aria-disabled="true"><span class="k">No matches</span></li>`;
}
function choose(n) {
  const h = hits[n]; if (!h) return;
  res.innerHTML = ''; q.value = h.type === 'e' ? '' : h.lbl; q.blur();
  if (h.r) return go(h.r, h.type === 'h' ? `h=${h.id}&t=${h.t}` : `p=${h.pid}&t=${h.t ?? ''}${h.type === 'e' ? '&e' : ''}`);
  const t = h.t ?? Math.min(Math.max(tOf(LW + chartW() / 2), T0), NOW);
  if (h.type === 'h') select({ type: 'h', id: h.id, t }); else select({ type: 'p', i: h.i, t });
  reveal(h.i, t);
  if (h.type === 'e') panel.querySelector('li.on')?.scrollIntoView({ block: 'center' }); else panel.scrollTop = 0;
  if (matchMedia('(max-width:820px)').matches) panel.classList.remove('min');
}
q.addEventListener('input', search);
q.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!hits.length) return; hi = (hi + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; [...res.children].forEach((li, i) => li.setAttribute('aria-selected', i === hi)); }
  else if (e.key === 'Enter') choose(hi);
  else if (e.key === 'Escape') { res.innerHTML = ''; q.blur(); }
});
res.addEventListener('pointerdown', e => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); choose(+li.dataset.i); } });
q.addEventListener('blur', () => setTimeout(() => res.innerHTML = '', 150));

// ---------- interaction ----------
let drag = null;
stage.addEventListener('pointerdown', e => {
  if (e.target !== cv) return;
  drag = { x: e.clientX, y: e.clientY, x0: v.x0, sy: v.sy, moved: false };
  cv.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove', e => {
  if (!drag && e.target !== cv) { if (hov) { hov = null; req(); } tip.style.display = 'none'; return; } // over the navigator
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; stage.classList.add('drag'); }
    if (drag.moved) { v.x0 = drag.x0 - dx / v.ppy; v.sy = drag.sy - dy; clamp(); hov = null; tip.style.display = 'none'; req(); return; }
  }
  const h = hit(mx, my);
  if ((h && h.p) !== (hov && hov.p) || h?.run.a !== hov?.run.a || h?.h !== hov?.h || h?.y0 !== hov?.y0) { hov = h; req(); }
  if (!h) { tip.style.display = 'none'; return; }
  tip.innerHTML = `<b>${esc(h.p.name)}</b> · ${span(h.run)}<br>${label(h.h, h.t)}${h.w < 1 ? ` · ${pct(h.w)} of the land` : ''}`;
  tip.style.display = 'block';
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  tip.style.left = Math.min(mx + 14, W - tw - 6) + 'px'; tip.style.top = (my + 16 + th > HT ? my - th - 10 : my + 16) + 'px';
});
const endDrag = e => {
  if (!drag) return;
  const moved = drag.moved; drag = null; stage.classList.remove('drag');
  if (moved || e.type === 'pointercancel') return;
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  if (mx < LW && my > AX) {
    const p = placeAt((my - AX + v.sy) / v.rh);
    if (p) return select({ type: 'p', i: p.i, t: null });
  }
  const h = hit(mx, my);
  if (!h) return select(null);
  select({ type: 'b', i: h.p.i, id: h.h.id, t: h.t });
  if (matchMedia('(max-width:820px)').matches) panel.classList.remove('min');
};
stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
stage.addEventListener('pointerleave', () => { if (!drag) { hov = null; tip.style.display = 'none'; req(); } });
stage.addEventListener('wheel', e => {
  e.preventDefault();
  const r = cv.getBoundingClientRect();
  if (e.ctrlKey || e.metaKey) zoomX(Math.exp(-e.deltaY * .002), e.clientX - r.left);
  else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { v.x0 += (e.deltaX || e.deltaY) / v.ppy; clamp(); req(); }
  else { v.sy += e.deltaY; clamp(); req(); }
}, { passive: false });
addEventListener('keydown', e => {
  if (e.target.closest?.('input,textarea')) return;
  if (e.key === '+' || e.key === '=') zoomX(1.4);
  else if (e.key === '-' || e.key === '_') zoomX(1 / 1.4);
  else if (e.key === 'ArrowLeft') { v.x0 -= 60 / v.ppy; clamp(); req(); }
  else if (e.key === 'ArrowRight') { v.x0 += 60 / v.ppy; clamp(); req(); }
  else if (e.key === 'Escape') select(null);
});
document.getElementById('zy+').onclick = () => zoomY(1.2);
document.getElementById('zy-').onclick = () => zoomY(1 / 1.2);
document.getElementById('fit').onclick = fitAll;
document.getElementById('ptog').onclick = () => panel.classList.toggle('min');
// On a phone the header (search and controls) folds to one line so the chart gets the screen; the button opens it again.
const hdr = document.querySelector('header'), htog = document.getElementById('htog');
function foldHeader(min) { hdr.classList.toggle('min', min); htog.textContent = min ? 'Search & controls' : 'Hide controls'; htog.setAttribute('aria-expanded', String(!min)); }
htog.onclick = () => foldHeader(!hdr.classList.contains('min'));
new ResizeObserver(resize).observe(stage);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { theme(); select(sel); });

// ---------- years navigator ----------
// As in the states view (app.js): a line for all the years with the span on screen highlighted. Drag either end of the
// highlight to change the first or last year shown, drag the highlight to slide both, click the line to centre there.
// It starts docked in the header; undocked it floats over the chart, moved by its top bar and resized by its corner.
// Docked or not, and where it floats, are remembered with the states view's (localStorage wst-nav).
const nav = document.getElementById('nav'), nbar = nav.querySelector('.bar'), ntrk = nav.querySelector('.trk'), nhl = nav.querySelector('.hl'), nrz = nav.querySelector('.rz');
const nhd = [...nav.querySelectorAll('.hd')], nlbl = document.getElementById('navlbl'), navdk = document.getElementById('navdk'), navdock = document.getElementById('navdock');
const NA = T0 - 2, NB = NOW + 2;           // the same limits clamp() puts on the view
const nSpan = () => chartW() / v.ppy, nMin = () => chartW() / 400;
let nst = { docked: true, fx: 0, fy: 1, w: null };
try { Object.assign(nst, JSON.parse(localStorage.getItem('wst-nav')) || {}); } catch {}
const nSave = () => { try { localStorage.setItem('wst-nav', JSON.stringify(nst)); } catch {} };
const fmtY = (t, sp) => {
  t = Math.min(NOW, Math.max(T0, t));
  if (sp >= 8) return yl(Math.min(now.getFullYear(), Math.round(t)));
  const y = Math.floor(t), m = Math.min(11, Math.floor((t - y) * 12));
  return `${MON[m]} ${yl(y)}`;
};
function updNav() {
  const w = ntrk.clientWidth; if (!w) return;
  const a = v.x0, s = nSpan(), k = w / (NB - NA);
  nhl.style.left = (a - NA) * k + 'px'; nhl.style.width = Math.max(2, s * k) + 'px';
  nlbl.textContent = `${fmtY(a, s)} – ${fmtY(a + s, s)}`;
  nhd[0].setAttribute('aria-valuetext', fmtY(a, s)); nhd[1].setAttribute('aria-valuetext', fmtY(a + s, s));
}
function navTicks() {
  const w = ntrk.clientWidth; if (!w) return;
  ntrk.querySelectorAll('.tk').forEach(n => n.remove());
  const px = t => (t - NA) / (NB - NA) * w;
  const gap = REG.start < 0 ? 62 : 46; // BC labels are wider
  const step = [10, 25, 50, 100, 200, 250, 500, 1000].find(s => s / (NB - NA) * w >= gap) || 1000;
  let h = '';
  for (let y = Math.ceil(NA / step) * step; y <= NB; y += step) if (y && astro(y) >= T0 && px(astro(y)) - px(T0) >= gap) h += `<div class="tk" style="left:${px(astro(y))}px">${y < 0 ? -y + ' BC' : y}</div>`;
  h += `<div class="tk" style="left:${px(T0)}px">${REG.start < 0 ? -REG.start + ' BC' : REG.start < 100 ? REG.start + ' AD' : REG.start}</div>`;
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
function setSpan(a, b) { v.ppy = chartW() / (b - a); clamp(); v.x0 = a; clamp(); req(); }
const moveA = (d, a, b) => setSpan(Math.max(NA, Math.min(a + d, b - nMin())), b);
const moveB = (d, a, b) => setSpan(a, Math.min(NB, Math.max(b + d, a + nMin())));
let nd = null;
ntrk.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  e.preventDefault();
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

// ---------- regions ----------
// Switching region loads the page again with ?r=, keeping ?brief and ?debug; a search hit in another region passes what
// to show in the hash (#p=place&t=year, #h=ruler&t=year).
function go(r, hash = '') {
  const u = new URL(location.href); u.searchParams.set('r', r); if (r === GEO.regions[0].id) u.searchParams.delete('r');
  const qs = u.searchParams.toString().replace(/=(?=&|$)/g, '');
  location.href = u.pathname + (qs ? '?' + qs : '') + (hash ? '#' + hash : '');
}
const rsel = document.getElementById('reg');
rsel.innerHTML = GEO.regions.map(r => `<option value="${r.id}"${r === REG ? ' selected' : ''}>${esc(r.title)}</option>`).join('');
rsel.onchange = () => go(rsel.value);
// ---------- link to this view ----------
// The hash says what is selected and where the view is, so a bookmark opens the same view (the region and
// ?brief are in the query): #p=fr&h=ott&t=1520.5&y=1450,1650&rh=30&top=hu,0.5
//   p=place: a country's history; h=ruler: everywhere it ruled; both: that ruler's time in that country (a block);
//   t: the year picked; y: first and last year on screen; rh: row height; top: the country at the top edge and
//   how far below its top, in rows. A link with no y (a search hit from another region) brings the selection into view.
function selHash() {
  const s = sel; if (!s) return '';
  const t = s.t == null || !isFinite(s.t) ? '' : `&t=${+s.t.toFixed(2)}`;
  return s.type === 'h' ? `h=${s.id}${t}` : `p=${P[s.i].id}${s.type === 'b' ? '&h=' + s.id : ''}${t}`;
}
function viewHash() {
  const r = v.sy / v.rh, p = placeAt(r) || P[P.length - 1];
  return `y=${+v.x0.toFixed(2)},${+tOf(W).toFixed(2)}&rh=${+v.rh.toFixed(1)}` + (p ? `&top=${p.id},${+(r - p.y).toFixed(2)}` : '');
}
function writeHash() {
  hashTimer = 0; const s = selHash(), h = (s ? s + '&' : '') + viewHash();
  if (location.hash.slice(1) !== h) history.replaceState(history.state, '', location.pathname + location.search + '#' + h);
}
function queueHash() { if (booted && !hashTimer) hashTimer = setTimeout(writeHash, 300); }
function fromHash() {
  const hp = new URLSearchParams(location.hash.slice(1)); if (!hp.size) return;
  const ys = (hp.get('y') || '').split(',').map(Number), view = ys.length === 2 && ys.every(isFinite) && ys[1] > ys[0];
  if (view) {
    if (+hp.get('rh')) v.rh = Math.min(Math.max(+hp.get('rh'), 12), 72);
    v.ppy = chartW() / (ys[1] - ys[0]); clamp(); v.x0 = ys[0]; clamp();
    const [k, off] = (hp.get('top') || '').split(','), tp = P.find(p => p.id === k);
    v.sy = tp ? (tp.y + Math.min(+off || 0, tp.h)) * v.rh : 0; clamp(); req();
  }
  const t = hp.get('t') ? Math.min(Math.max(+hp.get('t'), T0), NOW) : null, p = P.find(p => p.id === hp.get('p')), hid = H[hp.get('h')] ? hp.get('h') : null;
  if (p && hid) { select({ type: 'b', i: p.i, id: hid, t: t ?? NOW }); if (!view) reveal(p.i, t ?? NOW); }
  else if (hid) { select({ type: 'h', id: hid, t: t ?? NOW }); const i = P.findIndex(p => segHas(p, hid, t)); if (i >= 0 && !view) reveal(i, t ?? NOW); }
  else if (p) { select({ type: 'p', i: p.i, t }); if (t != null && !view) reveal(p.i, t); if (hp.has('e')) panel.querySelector('li.on')?.scrollIntoView({ block: 'center' }); }
  else select(null);
}
const segHas = (p, id, t) => p.seg.some(g => (t == null || (g.a <= t && t < g.b)) && g.hs.some(x => x[0] === id));

// ---------- boot ----------
document.getElementById('sub').textContent = `${REG.title}, ${yl(T0)} to today: rows are today’s countries, blocks the states that ruled them`;
document.title = `${REG.title}: who ruled this land? · World States Timeline`;
if (matchMedia('(max-width:820px)').matches) { panel.classList.add('min'); foldHeader(true); }
theme(); resize(); setDock(nst.docked !== false); fitAll(); syncOpen(); intro(); fromHash();
addEventListener('hashchange', fromHash); booted = true; queueHash();
// the names column is measured again in the web font; keep the years on screen as they were (as a link gave them)
if (document.fonts) document.fonts.ready.then(() => { const a = v.x0, b = tOf(W); resize(); v.ppy = chartW() / (b - a); clamp(); v.x0 = a; clamp(); req(); });
}
