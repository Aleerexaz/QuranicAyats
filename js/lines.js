// The buttons carry a girih, the woven star lattice of Samarkand (and of the doors at the gate), in fine grey line on white.
// On hover, light enters at both ends and travels along the lines from joint to joint, the way a pen would: some threads run
// ahead, others weave in behind them, until the two sides meet in the middle. Only the lines ever change.
const { gsap } = window, TAU = Math.PI * 2, rad = d => d * Math.PI / 180; export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* ---- the pattern ---- */
export const polygon = (cx, cy, n, e, rot) => { const r = e / 2 / Math.sin(Math.PI / n); return Array.from({ length: n }, (_, i) => { const a = rad(rot + i * 360 / n); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }); };
// Every edge of a tile is crossed at its midpoint by two lines at one angle; inside the tile they run on until they reach another edge.
export function strands(pts, angle) {
  const n = pts.length, mid = pts.map((p, i) => { const q = pts[(i + 1) % n]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, Math.atan2(q[1] - p[1], q[0] - p[0])]; }), k = angle * n / 180, xy = m => [m[0], m[1]];
  if (Number.isInteger(k)) return mid.map((a, i) => [xy(a), xy(mid[(i + k) % n])]);
  return mid.map((a, i) => { const b = mid[(i + 1) % n], u = a[2] + rad(angle), v = b[2] + rad(180 - angle), c = [Math.cos(u), Math.sin(u)], d = [Math.cos(v), Math.sin(v)], t = ((b[0] - a[0]) * -d[1] + d[0] * (b[1] - a[1])) / (c[0] * -d[1] + d[0] * c[1]); return [xy(a), [a[0] + c[0] * t, a[1] + c[1] * t], xy(b)]; });
}
// Pills: octagons and squares, spaced so that a whole star lands on each end whatever the width. Icons: one twelve-pointed star round them.
function lattice(W, H, one) {
  const out = [], c = H / 2; if (one) return { out: strands(polygon(one[0], one[1], 12, one[2] * 2 * Math.tan(rad(15)), 15), 60), ends: [one], reach: one[2] };
  const short = W - H < .4 * H, n = short ? 0 : Math.max(1, Math.round((W - H) / (.62 * H))), D = short ? .62 * H : (W - H) / n, x0 = short ? W / 2 : c, e = D / (1 + Math.SQRT2), rows = Math.ceil(c / D);
  for (let j = -rows; j <= rows; j++) for (let i = -1; i <= n + 1; i++) { const x = x0 + i * D, y = c + j * D; out.push(...strands(polygon(x, y, 8, e, 22.5), 67.5), ...strands(polygon(x + D / 2, y + D / 2, 4, e, 0), 67.5)); }
  return { out: out.filter(s => s.some(([x, y]) => x > -4 && x < W + 4 && y > -4 && y < H + 4)), ends: [[c, c], [W - c, c]], reach: c };
}
// When does the light reach each joint? It enters round the outer side of both ends. Every line has a pace of its own (v), the same on
// both sides, which is what lets some threads run ahead.
export const chance = (x, y) => { const v = Math.sin(Math.round(x) * 12.9898 + Math.round(y) * 78.233) * 43758.5453; return v - Math.floor(v); };
function timing({ out, ends, reach }, W, H, single) {
  const key = p => Math.round(p[0] * 2) + ',' + Math.round(p[1] * 2), J = new Map(), joint = p => { const k = key(p); if (!J.has(k)) J.set(k, { x: p[0], y: p[1], t: Infinity, to: [] }); return J.get(k); };
  const S = out.map(pts => { let len = 0; const seg = pts.slice(1).map((p, i) => { const l = Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]); len += l; return l; }), a = joint(pts[0]), b = joint(pts.at(-1)), v = 1 / (.62 + 1.05 * chance(Math.min(a.x + b.x, 2 * W - a.x - b.x), Math.abs(a.y + b.y - H))), s = { pts, seg, len, a, b, v }; a.to.push([b, len / v]); b.to.push([a, len / v]); return s; });
  const open = [...J.values()], u = x => clamp(Math.min(x, W - x) / (W / 2));
  for (const j of open) ends.forEach(([x, y], i) => { const dx = j.x - x, dy = j.y - y, r = Math.hypot(dx, dy); if (r > reach * .55 && r < reach * 1.3) { const side = single ? Math.abs(dx) : i ? dx : -dx; if (side > r * .5) j.t = Math.min(j.t, Math.acos(clamp(side / r)) * reach * .6); } });
  while (open.length) { let m = 0; for (let i = 1; i < open.length; i++) if (open[i].t < open[m].t) m = i; const j = open.splice(m, 1)[0]; if (j.t === Infinity) break; for (const [k, l] of j.to) if (j.t + l < k.t) k.t = j.t + l; }
  const live = S.filter(s => s.a.t < Infinity || s.b.t < Infinity); let end = 0;
  for (const s of live) { s.done = (s.len / s.v + s.a.t + s.b.t) / 2; end = Math.max(end, s.done); s.u = u((s.a.x + s.b.x) / 2); s.dim = single ? 1 : 1 - .5 * s.u ** 1.3; }
  return { S: live, end };
}

/* ---- one button ---- */
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const shape = (g, w, h, r) => { g.beginPath(); g.moveTo(r, 0); g.arcTo(w, 0, w, h, r); g.arcTo(w, h, 0, h, r); g.arcTo(0, h, 0, 0, r); g.arcTo(0, 0, w, 0, r); g.closePath(); };
let mouse = matchMedia('(hover:hover)').matches && !matchMedia('(pointer:coarse)').matches; const all = new Map();
class Lines {
  constructor(b) {
    this.b = b; this.p = 0; this.g = 0; this.want = 0; this.primary = b.matches('.btn'); this.time = this.primary ? 2.35 : b.matches('.ghost') ? 1.95 : 1.4;
    this.c = canvas(1, 1); this.c.className = 'lines'; this.c.setAttribute('aria-hidden', 'true'); b.prepend(this.c); this.x = this.c.getContext('2d');
    const on = e => { if (e.pointerType !== 'touch' && !this.over) { this.over = 1; this.sync(); } };
    b.addEventListener('pointerenter', on); b.addEventListener('pointermove', on); b.addEventListener('pointerleave', () => { this.over = 0; this.sync(); });
    b.addEventListener('focus', () => { this.key = b.matches(':focus-visible'); this.sync(); }); b.addEventListener('blur', () => { this.key = 0; this.sync(); });
    new ResizeObserver(() => this.build()).observe(b, { box: 'border-box' }); this.build();
  }
  build() {
    const b = this.b, w = b.offsetWidth, h = b.offsetHeight, css = getComputedStyle(b), plan = css.getPropertyValue('--plan').trim(), k = Math.min(3, Math.max(2, devicePixelRatio || 1)), id = [w, h, plan, k, b.textContent].join(); if (!w || !plan || id === this.id) return; this.id = id;
    const box = b.getBoundingClientRect(), z = w / box.width, parts = [...b.childNodes].filter(n => n !== this.c).map(n => { const r = document.createRange(); r.selectNode(n); const q = n.nodeType === 3 ? r.getBoundingClientRect() : n.getBoundingClientRect(); return { x: (q.left - box.left) * z, y: (q.top - box.top) * z, w: q.width * z, h: q.height * z, icon: n.nodeName === 'svg' }; }).filter(q => q.w);
    const icon = parts.find(q => q.icon), star = plan === 'star' && icon ? [icon.x + icon.w / 2, icon.y + icon.h / 2, Math.min(h / 2 - 1.5, parseFloat(css.getPropertyValue('--reach')) || 21)] : null;
    Object.assign(this, timing(lattice(w, h, star), w, h, !!star), { w, h, k, r: Math.min(parseFloat(css.borderTopLeftRadius) || 0, h / 2, w / 2), fine: h < 60 ? .85 : 1 });
    this.c.width = w * k; this.c.height = h * k; this.rest = canvas(w * k, h * k); this.hole = canvas(w * k, h * k);
    // the lattice clears softly round the words, so they stay easy to read
    const o = this.hole.getContext('2d'); o.scale(k, k); o.shadowColor = '#000'; o.shadowBlur = 13 * k; o.shadowOffsetX = 4000 * k;
    for (const q of parts) { const py = q.icon ? 1 : -1, px = q.icon ? 1 : 7, X = q.x - px - 4000, Y = q.y - py, Wd = q.w + px * 2, Ht = q.h + py * 2; for (let i = 0; i < (q.icon ? 1 : 3); i++) { o.save(); o.translate(X, Y); shape(o, Wd, Ht, Math.min(Wd, Ht) / 2); o.fill(); o.restore(); } }
    const g = this.rest.getContext('2d'); g.scale(k, k); g.lineCap = g.lineJoin = 'round'; shape(g, w, h, this.r); g.clip();
    if (css.getPropertyValue('--rest').trim() !== '0') for (const s of this.S) { g.globalAlpha = s.dim; g.strokeStyle = '#bab6ae'; g.lineWidth = this.fine; g.beginPath(); this.part(g, s, 0, s.len); g.stroke(); }
    this.draw();
  }
  part(g, s, from, to) { // the piece of a line between two distances along it; returns where it ends
    let d = 0, at; for (let i = 0; i < s.seg.length; i++) { const l = s.seg[i], a = clamp((from - d) / l), z = clamp((to - d) / l), p = s.pts[i], q = s.pts[i + 1]; if (z > a) { if (!at) g.moveTo(p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a); at = [p[0] + (q[0] - p[0]) * z, p[1] + (q[1] - p[1]) * z]; g.lineTo(...at); } d += l; } return at;
  }
  draw() {
    if (!this.S) return; const { x: g, k, w, h } = this, T = this.p * 1.22 * this.end, tips = [];
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w * k, h * k); g.drawImage(this.rest, 0, 0);
    if (this.p > 0) {
      g.save(); g.scale(k, k); g.lineCap = g.lineJoin = 'round'; shape(g, w, h, this.r); g.clip(); const lit = [], still = [];
      for (const s of this.S) {
        const a = Math.max(0, T - s.a.t) * s.v, b = Math.max(0, T - s.b.t) * s.v; if (!a && !b) continue; const whole = a + b >= s.len;
        let heat = whole ? Math.exp(-(T - s.done) / (this.end * .09)) : 1; if (this.g > 0) heat = Math.max(heat, .9 * Math.exp(-(((s.u - this.g * 1.5 + .25) / .13) ** 2)));
        if (heat < .02) (still[Math.round(s.dim * 10)] ??= []).push(s); else lit.push([s, whole, a, b, heat]);
      }
      // lines that have settled share a stroke; only the ones still moving are drawn one by one
      const layers = [[t => 2.8 + 1.8 * t, '#ffc23a', t => .14 + .24 * t], [t => 1.1 + .35 * t, '#cf8a0a', () => 1], [t => .3 + .9 * t, '#ffb01c', t => t * .9]];
      layers.forEach(([width, style, alpha], n) => {
        g.strokeStyle = style; if (n < 2) still.forEach((list, d) => { g.globalAlpha = alpha(0) * d / 10; g.lineWidth = width(0) * this.fine; g.beginPath(); for (const s of list) { g.moveTo(...s.pts[0]); for (let i = 1; i < s.pts.length; i++) g.lineTo(...s.pts[i]); } g.stroke(); });
        for (const [s, whole, a, b, heat] of lit) { g.globalAlpha = alpha(heat) * s.dim; g.lineWidth = width(heat) * this.fine; g.beginPath(); if (whole) this.part(g, s, 0, s.len); else { if (a) this.part(g, s, 0, a); if (b) this.part(g, s, s.len - b, s.len); } g.stroke(); }
      });
      // a point of light at the head of every line being drawn
      g.beginPath(); for (const [s, whole, a, b] of lit) if (!whole) { g.save(); g.beginPath(); if (a) tips.push([this.part(g, s, 0, a), s.dim]); if (b) { const r = { ...s, pts: [...s.pts].reverse(), seg: [...s.seg].reverse() }; tips.push([this.part(g, r, 0, b), s.dim]); } g.restore(); }
      for (const [q, d] of tips) if (q) for (const [r, c, al] of [[4.2, '#ffbe3c', .22], [2.3, '#ffa91a', .6], [1, '#fffbe9', 1]]) { g.globalAlpha = al * d; g.fillStyle = c; g.beginPath(); g.arc(q[0], q[1], r * this.fine, 0, TAU); g.fill(); }
      g.restore();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; g.drawImage(this.hole, 0, 0);
  }
  to(v, delay = 0) {
    this.want = v; gsap.killTweensOf(this); this.g = 0; const d = Math.abs(v - this.p), draw = () => this.draw(); if (!d) return draw();
    gsap.to(this, { p: v, duration: v ? .4 + this.time * d : .3 + this.time * .55 * d, ease: 'sine.inOut', delay, onUpdate: draw, onComplete: () => { draw(); if (v && this.primary) gsap.fromTo(this, { g: 0 }, { g: 1, duration: 2.8, ease: 'sine.inOut', delay: 1.6, repeat: -1, repeatDelay: 3.4, onUpdate: draw }); } });
  }
  sync(delay) { if (this.held) return; const v = this.over || this.key || this.here && (this.b.getAttribute('aria-selected') === 'true' || !mouse && !this.b.matches('[role=tab]')) ? 1 : 0; if (v !== this.want) this.to(v, v ? delay : 0); }
  reset() { this.held = 1; gsap.killTweensOf(this); this.g = 0; gsap.to(this, { p: 0, duration: .7, ease: 'sine.inOut', onUpdate: () => this.draw(), onComplete: () => { this.held = 0; this.want = 0; this.sync(); } }); }
  // while a recitation plays, its progress draws the lines
  hold(v) { if (!this.held) { gsap.killTweensOf(this); this.held = 1; this.g = 0; } this.p += (v - this.p) * .07; if (Math.abs(v - this.p) < .0004) this.p = v; this.draw(); }
  free() { if (!this.held) return; this.held = 0; this.want = -1; this.sync(); }
}
// Without a mouse there is no hover, so each screen's buttons draw themselves as it arrives. What a device says about itself is not
// always true (laptops with a touchscreen, some phones), so whichever is really used decides.
addEventListener('pointermove', e => { if (mouse || e.pointerType !== 'mouse') return; mouse = true; for (const l of all.values()) if (l.want === 1 && !l.held && l.b.getAttribute('aria-selected') !== 'true') l.reset(); }, { passive: true });
addEventListener('pointerdown', e => { if (mouse && e.pointerType === 'touch') { mouse = false; resync(); } }, { passive: true });
const HOME = { enter: 'gate', open: 'stage', previous: 'stage', back: 'stage' };
export function dress(root = document) { root.querySelectorAll('[data-lines]').forEach(b => { if (!all.has(b)) { const l = new Lines(b); l.home = HOME[b.id] || (b.closest('#acts') ? 'letter' : 'skies'); all.set(b, l); } }); }
export function screen(v) { for (const l of all.values()) { const here = l.home === v; if (here !== l.here) { l.here = here; l.sync(l.primary ? 1.1 : 1.6); } } }
export const linesOf = b => all.get(b);
export const resync = () => all.forEach(l => l.sync());
