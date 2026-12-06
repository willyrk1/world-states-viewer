// Places view (prototype). Reads GEO (geo/data.js). Rows are today's countries; each row is coloured by who ruled that
// land, and neighbouring rows with the same ruler at the same time join into one block.
// Sections: helpers · model · columns & blocks · view · drawing · hit testing · panel · interaction · boot.
{
// ---------- helpers ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const D = s => { if (!s) return null; const [y, m = 1, d = 1] = String(s).split('-').map(Number); return y + ((m - 1) * 30.44 + (d - 1)) / 365.25; };
const fmtD = s => { if (!s) return ''; const p = String(s).split('-').map(Number); return p.length === 3 ? `${p[2]} ${MON[p[1] - 1]} ${p[0]}` : p.length === 2 ? `${MON[p[1] - 1]} ${p[0]}` : String(p[0]); };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FONT = 'Overpass, system-ui, sans-serif';
const now = new Date();
const NOW = now.getFullYear() + (now.getMonth() * 30.44 + now.getDate() - 1) / 365.25;
const T0 = GEO.startYear, AX = 30, EPS = 1e-6;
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

// ---------- model ----------
// H: holder id -> holder, with nm = [[t, name]], vr = [[a, b, overlord]]. P: places, each with seg = [{a, b, hs: [[id, w]], note, s}].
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
{
  const par = [];
  const find = i => par[i] === i ? i : (par[i] = find(par[i]));
  let prev = [];
  for (const c of COLS) {
    for (const r of c.runs) {
      const q = prev.find(s => s.key === r.key && Math.abs(s.y0 - r.y0) < EPS && Math.abs(s.y1 - r.y1) < EPS);
      if (q) { r.blk = q.blk; BLK[q.blk].b = c.b; }
      else { r.blk = BLK.length; par.push(BLK.length); BLK.push({ a: c.a, b: c.b, y0: r.y0, y1: r.y1, h: r.h, of: r.of, key: r.key, name: r.name, short: r.short }); }
      for (const s of prev) if (s.key === r.key && s.y0 < r.y1 - EPS && r.y0 < s.y1 - EPS) par[find(s.blk)] = find(r.blk);
    }
    prev = c.runs;
  }
  BLK.forEach((b, i) => b.comp = find(i));
}
const COMPS = {};
for (const b of BLK) (COMPS[b.comp] ??= []).push(b);

// ---------- view ----------
const cv = document.getElementById('cv'), ctx = cv.getContext('2d'), stage = document.getElementById('stage');
const tip = document.getElementById('tip'), panel = document.getElementById('panel');
const v = { x0: T0, ppy: 4, rh: 30, sy: 0 };
let W = 0, HT = 0, LW = 170, hatch = {}, sel = null, hov = null, raf = 0;
const chartW = () => W - LW;
const minP = () => chartW() / (NOW - T0 + 4);
const xOf = t => LW + (t - v.x0) * v.ppy;
const tOf = x => v.x0 + (x - LW) / v.ppy;
const yOf = r => AX + r * v.rh - v.sy;
function clamp() {
  v.ppy = Math.min(Math.max(v.ppy, minP()), 400);
  const span = chartW() / v.ppy;
  v.x0 = Math.min(Math.max(v.x0, T0 - 2), NOW + 2 - span);
  v.sy = Math.min(Math.max(v.sy, 0), Math.max(0, P.length * v.rh + 24 - (HT - AX)));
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
const req = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
function zoomX(f, cx = LW + chartW() / 2) { const t = tOf(cx); v.ppy *= f; clamp(); v.x0 = t - (cx - LW) / v.ppy; clamp(); req(); }
function zoomY(f) { const r = (v.sy + (HT - AX) / 2) / v.rh; v.rh = Math.min(Math.max(v.rh * f, 12), 72); v.sy = r * v.rh - (HT - AX) / 2; clamp(); req(); }
function fitAll() { v.rh = Math.min(Math.max((HT - AX - 24) / P.length, 18), 44); v.sy = 0; v.ppy = minP(); v.x0 = T0 - 2; clamp(); req(); }

// ---------- drawing ----------
function hatchOf(o) {
  if (hatch[o]) return hatch[o];
  const c = document.createElement('canvas'); c.width = c.height = 8;
  const g = c.getContext('2d');
  g.strokeStyle = H[o].strong; g.globalAlpha = pal.dk ? .5 : .45; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(-2, 10); g.lineTo(10, -2); g.moveTo(6, 10); g.lineTo(10, 6); g.moveTo(-2, 2); g.lineTo(2, -2); g.stroke();
  return hatch[o] = ctx.createPattern(c, 'repeat');
}
function tickStep() { const want = 90 / v.ppy; for (const s of [1, 2, 5, 10, 20, 25, 50, 100]) if (s >= want) return s; return 100; }
const dimmed = b => sel?.type === 'h' && b.h.id !== sel.id;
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
  for (let i = 1; i < P.length; i++) { const y = Math.round(yOf(i)) + .5; ctx.moveTo(LW, y); ctx.lineTo(W, y); }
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
    for (const b of list) {
      const x0 = Math.max(xOf(b.a), LW), x1 = Math.min(xOf(b.b), W), y0 = Math.max(yOf(b.y0), top), y1 = Math.min(yOf(b.y1), bot);
      if (x1 - x0 > 20 && y1 - y0 >= 13) cand.push({ b, x0, x1, y0, y1, ar: (x1 - x0) * (y1 - y0) });
    }
    cand.sort((p, q) => q.ar - p.ar);
    let done = false;
    for (const { b, x0, x1, y0, y1 } of cand.slice(0, 6)) {
      const w = x1 - x0 - 8, h = y1 - y0, wt = b.y1 - b.y0 > 1.5 ? 800 : 600;
      const texts = [...new Set([b.name, b.short, b.h.short].filter(Boolean))];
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
  if (sel?.type === 'p') { ctx.strokeStyle = pal.ink; ctx.lineWidth = 2; ctx.strokeRect(LW - 1, yOf(sel.i) + 1, W - LW + 2, v.rh - 2); }
  if (hov) { ctx.strokeStyle = pal.ink; ctx.lineWidth = 1.5; ctx.strokeRect(xOf(hov.g.a) + .75, yOf(hov.y0) + .75, xOf(hov.g.b) - xOf(hov.g.a) - 1.5, (hov.y1 - hov.y0) * v.rh - 1.5); }
  ctx.restore();
  // row labels
  ctx.save(); ctx.beginPath(); ctx.rect(0, AX, LW, HT - AX); ctx.clip();
  ctx.fillStyle = pal.bg; ctx.fillRect(0, AX, LW, HT - AX);
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (const p of P) {
    const y = yOf(p.i);
    if (y > HT || y + v.rh < AX) continue;
    const on = sel?.type === 'p' && sel.i === p.i;
    ctx.font = `${on ? 800 : 600} ${Math.min(13, Math.max(10, v.rh * .5))}px ${FONT}`;
    ctx.fillStyle = on ? pal.ink : pal.muted; ctx.fillText(p.name, LW - 12, y + v.rh / 2 + 1);
  }
  ctx.restore();
  // axis
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, AX);
  ctx.strokeStyle = pal.grid; ctx.beginPath(); ctx.moveTo(0, AX - .5); ctx.lineTo(W, AX - .5); ctx.stroke();
  const st = tickStep();
  ctx.font = `600 12px ${FONT}`; ctx.fillStyle = pal.muted; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let y = Math.ceil(t0 / st) * st; y <= t1; y += st) {
    const x = xOf(y); if (x < LW + 14) continue;
    ctx.fillText(String(y), x, AX / 2 + 1);
    ctx.fillRect(x - .5, AX - 6, 1, 6);
  }
}

// ---------- hit testing ----------
function hit(mx, my) {
  if (mx < LW || my < AX) return null;
  const r = (my - AX + v.sy) / v.rh, i = Math.floor(r);
  const p = P[i]; if (!p) return null;
  const t = tOf(mx); if (t < T0 || t > NOW) return null;
  const g = segAt(p, t);
  let y = i;
  for (const [k, [hid, w]] of g.hs.entries()) { if (r < y + w || k === g.hs.length - 1) return { p, g, h: H[hid], w, y0: y, y1: y + w, t }; y += w; }
  return null;
}
const pct = w => `${Math.round(w * 100)}%`;
const span = g => `${g.s ? fmtD(g.s) : T0} – ${g.e ? fmtD(g.e) : 'today'}`;
const label = (h, t) => { const o = ofAt(h, t); return esc(nameAt(h, t)) + (o ? ` <span class="note">(under ${esc(nameAt(H[o], t))})</span>` : ''); };

// ---------- panel ----------
const sw = h => `<i class="sw" style="background:${h.fill};box-shadow:inset 0 0 0 1px ${h.strong}"></i>`;
const tmid = g => (g.a + g.b) / 2;
function intro() {
  const ex = (style, txt) => `<i style="${style}"></i><span>${txt}</span>`;
  const y = H.yu, o = H.ott, s = H.srb;
  panel.innerHTML = `<h2>${esc(GEO.title)}</h2>
<p>Each row is one of today’s countries. Its colour shows who ruled that land at the time, so where neighbouring rows share a ruler they join into one block: Yugoslavia is one block across seven rows that splits into today’s seven states.</p>
<div class="key">
${ex(`background:${y.fill}`, 'Held by one state')}
${ex(`background:linear-gradient(${o.fill} 0 50%,${pal.bg} 50% 54%,${s.fill} 54%)`, 'Split: a second ruler held over about a quarter of the land; lanes are sized by rough share')}
${ex(`background:repeating-linear-gradient(135deg,${s.fill} 0 4px,${o.strong} 4px 6px)`, 'Hatched: a vassal, autonomous or puppet state, striped in its overlord’s colour')}
${ex(`background:linear-gradient(90deg,${H.hab.fill} 0 48%,${pal.muted} 48% 52%,${H.hab.fill} 52%)`, 'Dashed line: same state, new name or status')}
</div>
<p class="note">Click a block for that country’s history. Drag to pan; Ctrl + scroll or + and − zoom the years.</p>
<p class="note">A prototype: ${P.length} countries since ${T0}. Shares are rough estimates of today’s area, and wartime occupations are shown as the occupier.</p>`;
}
function showPlace(p, at) {
  const cur = at ? segAt(p, at) : null;
  panel.innerHTML = `<div class="top"><button data-x="intro">← Key</button></div><h2>${esc(p.name)}</h2><p class="meta">Who ruled the land of today’s ${esc(p.name)}</p>
<ol class="per">${p.seg.map(g => `<li class="${g === cur ? 'on' : ''}"><span class="d">${span(g)}</span><div><div class="hs">${g.hs.map(([hid, w]) => `<button data-h="${hid}" data-t="${tmid(g)}">${sw(H[hid])}${label(H[hid], tmid(g))}${g.hs.length > 1 ? ` <span class="note">${pct(w)}</span>` : ''}</button>`).join('')}</div>${g.note ? `<p>${esc(g.note)}</p>` : ''}</div></li>`).join('')}</ol>`;
}
function showHolder(h, at) {
  const held = [];
  for (const p of P) for (const g of p.seg) { const e = g.hs.find(([id]) => id === h.id); if (e) held.push({ p, g, w: e[1] }); }
  held.sort((a, b) => a.g.a - b.g.a || a.p.i - b.p.i);
  const st = stAt(h, at ?? NOW), names = h.nm.map(n => n[1]);
  panel.innerHTML = `<div class="top"><button data-x="intro">← Key</button>${st ? `<a href="index.html#s-${st.replace(/_/g, '-')}">Open in the states view</a>` : ''}</div>
<h2>${esc(nameAt(h, at ?? NOW))}</h2>${names.length > 1 ? `<p class="meta">${names.map(esc).join(' → ')}</p>` : ''}${h.note ? `<p class="note">${esc(h.note)}</p>` : ''}
${h.vr.length ? `<p class="note">${h.vr.map(([a, b, o]) => `Under ${esc(H[o].name)} ${a > -1e9 ? Math.floor(a) : ''}–${b < 1e9 ? Math.floor(b) : ''}`).join('; ')}.</p>` : ''}
<h3>Land of today’s countries it held</h3>
<ol class="per">${held.map(({ p, g, w }) => `<li><span class="d">${span(g).replace(' – ', '–')}</span><div><button class="pl" data-p="${p.i}" data-t="${tmid(g)}" style="min-height:26px;border-radius:13px;font-size:14px">${esc(p.name)}${w < 1 ? ` <span class="note">${pct(w)}</span>` : ''}</button></div></li>`).join('')}</ol>`;
}
function select(s) {
  sel = s;
  if (!s) intro();
  else if (s.type === 'p') showPlace(P[s.i], s.t);
  else showHolder(H[s.id], s.t);
  req();
}
panel.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.x === 'intro') select(null);
  else if (b.dataset.h) select({ type: 'h', id: b.dataset.h, t: +b.dataset.t });
  else if (b.dataset.p) { const i = +b.dataset.p, t = +b.dataset.t; select({ type: 'p', i, t }); reveal(i, t); }
});
function reveal(i, t) {
  const y = yOf(i); if (y < AX || y + v.rh > HT) { v.sy = i * v.rh - (HT - AX) / 2; }
  const x = xOf(t); if (x < LW || x > W) v.x0 = t - chartW() / v.ppy / 2;
  clamp(); req();
}

// ---------- interaction ----------
let drag = null;
stage.addEventListener('pointerdown', e => {
  if (e.target !== cv) return;
  drag = { x: e.clientX, y: e.clientY, x0: v.x0, sy: v.sy, moved: false };
  cv.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) { drag.moved = true; stage.classList.add('drag'); }
    if (drag.moved) { v.x0 = drag.x0 - dx / v.ppy; v.sy = drag.sy - dy; clamp(); hov = null; tip.style.display = 'none'; req(); return; }
  }
  const h = hit(mx, my);
  if ((h && h.p) !== (hov && hov.p) || h?.g !== hov?.g || h?.h !== hov?.h) { hov = h; req(); }
  if (!h) { tip.style.display = 'none'; return; }
  const others = h.g.hs.length > 1 ? `<br>${h.g.hs.map(([id, w]) => `${esc(nameAt(H[id], h.t))} ${pct(w)}`).join(' · ')}` : '';
  tip.innerHTML = `<b>${esc(h.p.name)}</b> · ${span(h.g)}<br>${label(h.h, h.t)}${others}`;
  tip.style.display = 'block';
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  tip.style.left = Math.min(mx + 14, W - tw - 6) + 'px'; tip.style.top = (my + 16 + th > HT ? my - th - 10 : my + 16) + 'px';
});
const endDrag = e => {
  if (!drag) return;
  const moved = drag.moved; drag = null; stage.classList.remove('drag');
  if (moved || e.type === 'pointercancel') return;
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  if (mx < LW && my > AX) { const i = Math.floor((my - AX + v.sy) / v.rh); if (P[i]) return select({ type: 'p', i, t: null }); }
  const h = hit(mx, my);
  if (!h) return select(null);
  select({ type: 'p', i: h.p.i, t: h.t });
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
document.getElementById('zx+').onclick = () => zoomX(1.5);
document.getElementById('zx-').onclick = () => zoomX(1 / 1.5);
document.getElementById('zy+').onclick = () => zoomY(1.2);
document.getElementById('zy-').onclick = () => zoomY(1 / 1.2);
document.getElementById('fit').onclick = fitAll;
document.getElementById('ptog').onclick = () => panel.classList.toggle('min');
new ResizeObserver(resize).observe(stage);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { theme(); select(sel); });

// ---------- boot ----------
document.getElementById('sub').textContent = `${GEO.title}, ${T0} to today: rows are today’s countries, blocks the states that ruled them (prototype)`;
if (matchMedia('(max-width:820px)').matches) panel.classList.add('min');
theme(); resize(); fitAll(); intro();
if (document.fonts) document.fonts.ready.then(() => { resize(); });
}
