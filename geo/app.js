// Places view (prototype). Reads GEO (geo/data.js). Rows are today's countries; each row is coloured by who ruled that
// land, and neighbouring rows with the same ruler at the same time join into one block.
// Sections: helpers · model · columns & blocks · view · drawing · hit testing · panel · interaction · boot.
{
// ---------- helpers ----------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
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

// ---------- model, columns & blocks (geo/layout.js) ----------
// Rows with h > 1 in geo/data.js can be expanded (their small states as lanes) or collapsed to one row (the default).
// ?open=germany,italy (or ?open=all) says which are expanded; toggling re-runs the layout and updates the URL.
const Q = new URLSearchParams(location.search);
let OPEN = Q.get('open') === 'all' ? 'all' : new Set((Q.get('open') || '').split(',').filter(Boolean));
let L, H, P, PH, pick, nameAt, ofAt, stAt, segAt, COLS, BLK, COMPS;
function relayout() { L = geoLayout(GEO, NOW, OPEN); ({ H, P, PH, pick, nameAt, ofAt, stAt, segAt, COLS, BLK, COMPS } = L); }
relayout();
// ?debug: show the fragmentation score (see geo/score.mjs) and list the split-off stacks in the console
const DEBUG = new URLSearchParams(location.search).has('debug');
if (DEBUG) for (const sp of L.SPLITS) if (sp.cost >= .5)
  console.log(`${Math.round(sp.cost)} row-years: ${sp.h.id} ${Math.floor(sp.a)}–${Math.floor(sp.b)} in ${sp.rows.map(r => P[r].name).join(', ')}`);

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
  v.sy = Math.min(Math.max(v.sy, 0), Math.max(0, PH * v.rh + 24 - (HT - AX)));
}
function resize() {
  const r = stage.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  W = r.width; HT = r.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(HT * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = `600 13px ${FONT}`;
  LW = Math.min(Math.max(...P.map(p => ctx.measureText(p.name).width + (p.x ? 16 : 0))) + 26, W * .4);
  clamp(); req();
}
const req = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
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
  if (sel?.type === 'p') { ctx.strokeStyle = pal.ink; ctx.lineWidth = 2; ctx.strokeRect(LW - 1, yOf(P[sel.i].y) + 1, W - LW + 2, P[sel.i].h * v.rh - 2); }
  if (hov) { ctx.strokeStyle = pal.ink; ctx.lineWidth = 1.5; ctx.strokeRect(xOf(hov.g.a) + .75, yOf(hov.y0) + .75, xOf(hov.g.b) - xOf(hov.g.a) - 1.5, (hov.y1 - hov.y0) * v.rh - 1.5); }
  ctx.restore();
  // row labels
  ctx.save(); ctx.beginPath(); ctx.rect(0, AX, LW, HT - AX); ctx.clip();
  ctx.fillStyle = pal.bg; ctx.fillRect(0, AX, LW, HT - AX);
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (const p of P) {
    const y = yOf(p.y) + (p.h - 1) * v.rh / 2;
    if (y > HT || y + p.h * v.rh < AX) continue;
    const on = sel?.type === 'p' && sel.i === p.i;
    ctx.font = `${on ? 800 : 600} ${Math.min(13, Math.max(10, v.rh * .5))}px ${FONT}`;
    ctx.fillStyle = on ? pal.ink : pal.muted; ctx.fillText(p.name, LW - 12, y + v.rh / 2 + 1);
    // expandable rows: a triangle at the left edge, ▸ collapsed, ▾ expanded (click it to toggle)
    if (p.x) { ctx.textAlign = 'left'; ctx.fillStyle = pal.ink; ctx.fillText(p.open ? '▾' : '▸', 9, y + v.rh / 2 + 1); ctx.textAlign = 'right'; }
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
  if (DEBUG) { ctx.font = `800 12px ${FONT}`; ctx.textAlign = 'left'; ctx.fillStyle = '#c0392b'; ctx.fillText(`score ${L.score} · ${L.splits} split-off stacks`, 8, AX / 2 + 1); }
}

// ---------- expanding ----------
const xb = document.getElementById('xall');
function syncOpen() {
  const u = new URL(location.href), ids = OPEN === 'all' ? 'all' : [...OPEN].join(',');
  if (ids) u.searchParams.set('open', ids); else u.searchParams.delete('open');
  const q = u.searchParams.toString().replace(/%2C/g, ',').replace(/=(?=&|$)/g, ''); // keep ?debug and commas readable
  history.replaceState(history.state, '', u.pathname + (q ? '?' + q : '') + u.hash);
  xb.textContent = P.filter(p => p.x).every(p => p.open) ? 'Collapse all' : 'Expand all';
}
function setOpen(o) { OPEN = o; relayout(); hov = null; tip.style.display = 'none'; clamp(); syncOpen(); select(sel); }
function toggle(i) {
  const o = OPEN === 'all' ? new Set(P.filter(p => p.x).map(p => p.id)) : new Set(OPEN), id = P[i].id;
  if (o.has(id)) o.delete(id); else o.add(id);
  setOpen(o);
}
xb.onclick = () => setOpen(P.filter(p => p.x).every(p => p.open) ? new Set() : 'all');

// ---------- hit testing ----------
const placeAt = r => P.find(p => r >= p.y && r < p.y + p.h);
function hit(mx, my) {
  if (mx < LW || my < AX) return null;
  const r = (my - AX + v.sy) / v.rh, p = placeAt(r);
  if (!p) return null;
  const t = tOf(mx); if (t < T0 || t > NOW) return null;
  const g = segAt(p, t);
  let y = p.y;
  for (const [k, [hid, w]] of g.hs.entries()) { const lh = g.lh[k]; if (r < y + lh || k === g.hs.length - 1) return { p, g, h: H[hid], w, y0: y, y1: y + lh, t }; y += lh; }
  return null;
}
const pct = w => `${Math.round(w * 100)}%`;
const span = g => `${g.s ? fmtD(g.s) : T0} – ${g.e ? fmtD(g.e) : 'today'}`;
const label = (h, t) => { const o = ofAt(h, t); return esc(nameAt(h, t)) + (o ? ` <span class="note">(under ${esc(nameAt(H[o], t))})</span>` : ''); };
// every name (and overlord) a ruler had during a period, in order: 'Holy Roman Empire states → Confederation of the Rhine → ...'
const labelSpan = (h, g) => {
  const ts = [g.a, ...h.nm.map(x => x[0]), ...h.vr.flatMap(x => [x[0], x[1]])].filter(t => t >= g.a && t < g.b - 1e-6).sort((p, q) => p - q);
  return ts.map(t => label(h, t)).filter((x, i, a) => i === 0 || x !== a[i - 1]).join(' → ');
};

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
<p class="note">Rows marked ▸ (${P.filter(p => p.x).map(p => esc(p.name)).join(', ')}) are shown in brief; click the ▸, or Expand all, to see their smaller states as lanes of their own.</p>
<p class="note">Click a block for that country’s history. Drag to pan; Ctrl + scroll or + and − zoom the years.</p>
<p class="note">A prototype: ${P.length} countries since ${T0}. Shares are rough estimates of today’s area, and wartime occupations are shown as the occupier.</p>`;
}
function showPlace(p, at) {
  const cur = at ? segAt(p, at) : null;
  const tg = p.x ? `<button data-tog="${p.i}">${p.open ? 'Collapse to one row' : 'Expand: show its smaller states'}</button>` : '';
  panel.innerHTML = `<div class="top"><button data-x="intro">← Key</button>${tg}</div><h2>${esc(p.name)}</h2><p class="meta">Who ruled the land of today’s ${esc(p.name)}${p.x ? (p.open ? ', in detail' : ', in brief') : ''}</p>
<ol class="per">${p.seg.map(g => `<li class="${g === cur ? 'on' : ''}"><span class="d">${span(g)}</span><div><div class="hs">${g.hs.map(([hid, w]) => `<button data-h="${hid}" data-t="${tmid(g)}">${sw(H[hid])}${labelSpan(H[hid], g)}${g.hs.length > 1 ? ` <span class="note">${pct(w)}</span>` : ''}</button>`).join('')}</div>${g.note ? `<p>${esc(g.note)}</p>` : ''}</div></li>`).join('')}</ol>`;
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
  else if (b.dataset.tog) toggle(+b.dataset.tog);
  else if (b.dataset.h) select({ type: 'h', id: b.dataset.h, t: +b.dataset.t });
  else if (b.dataset.p) { const i = +b.dataset.p, t = +b.dataset.t; select({ type: 'p', i, t }); reveal(i, t); }
});
function reveal(i, t) {
  const p = P[i], y = yOf(p.y); if (y < AX || y + p.h * v.rh > HT) { v.sy = (p.y + p.h / 2) * v.rh - (HT - AX) / 2; }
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
  const pr = mx < 28 && my > AX && placeAt((my - AX + v.sy) / v.rh);
  stage.style.cursor = pr?.x ? 'pointer' : '';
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
  if (mx < LW && my > AX) {
    const p = placeAt((my - AX + v.sy) / v.rh);
    if (p?.x && mx < 28) return toggle(p.i);
    if (p) return select({ type: 'p', i: p.i, t: null });
  }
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
theme(); resize(); fitAll(); syncOpen(); intro();
if (document.fonts) document.fonts.ready.then(() => { resize(); });
}
