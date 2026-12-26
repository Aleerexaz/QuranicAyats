// While the realm loads: night over the same dark sea, and a rosette of twelve-pointed stars drawn in light. The lines set out from the
// rim and are woven inward as far as the loading has really come, until they meet round the word in the middle. Then it opens on the gate.
import { polygon, strands, chance, clamp } from './lines.js';
const TAU = Math.PI * 2, rad = d => d * Math.PI / 180, soft = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const APO = .5 / Math.tan(rad(15)), HEX = Math.sqrt(3) / 2, RIM = 5.543; // measured in tile edges: a twelve-sided tile from centre to side, a hexagon, and the ring, which just touches the six outer stars

const same = p => p.map(v => Math.floor(v * 20 + .3719)).join(); // two points this close are one point; the odd shift keeps exact values off the boundary

// twelve-sided tiles with hexagons and squares between them; each line crosses the side of a tile at its middle, at sixty degrees
function weave() {
  const L = 2 * APO + 1, seen = new Set(), out = []; const tile = (x, y, n, rot) => { const k = n + ',' + same([x, y]); if (seen.has(k) || Math.hypot(x, y) > RIM + 2.2) return; seen.add(k); out.push(...strands(polygon(x, y, n, 1, rot), 60)); };
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = (i + j / 2) * L, y = j * L * HEX; tile(x, y, 12, 15); for (let k = 0; k < 6; k++) { const a = rad(k * 60), b = rad(k * 60 + 30); tile(x + Math.cos(a) * (APO + .5), y + Math.sin(a) * (APO + .5), 4, k * 60 + 45); tile(x + Math.cos(b) * (APO + HEX), y + Math.sin(b) * (APO + HEX), 6, 0); } }
  const J = new Map(), joint = p => { const k = same(p); if (!J.has(k)) { const r = Math.hypot(...p); J.set(k, { r, t: r > RIM * 1.02 ? 0 : Infinity, to: [] }); } return J.get(k); };
  const S = []; for (const pts of out) {
    const a = joint(pts[0]), b = joint(pts.at(-1)), m = pts.length > 2 ? pts[1] : [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], r = Math.hypot(...m); if (pts.slice(1).every((q, i) => apart(pts[i], q) > RIM * 1.03)) continue;
    const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), len = seg.reduce((x, y) => x + y), turn = Math.abs(((Math.atan2(m[1], m[0]) / rad(60)) % 1 + 1.5) % 1 - .5) * 60;
    const v = 1 / (.6 + 1.1 * chance(r * 9, turn)), s = { pts, seg, len, a, b, v, r }; a.to.push([b, len / v]); b.to.push([a, len / v]); S.push(s); // the pace repeats all the way round, so the drawing stays symmetrical
  }
  const open = [...J.values()]; while (open.length) { let m = 0; for (let i = 1; i < open.length; i++) if (open[i].t < open[m].t) m = i; const j = open.splice(m, 1)[0]; if (j.t === Infinity) break; for (const [k, l] of j.to) k.t = Math.min(k.t, j.t + l); }
  let end = 0; for (const s of S) { s.done = (s.len / s.v + s.a.t + s.b.t) / 2; end = Math.max(end, s.done); } return { S, end };
}
const apart = (p, q) => { const d = [q[0] - p[0], q[1] - p[1]], k = clamp(-(p[0] * d[0] + p[1] * d[1]) / (d[0] ** 2 + d[1] ** 2)); return Math.hypot(p[0] + d[0] * k, p[1] + d[1] * k); }; // how near a line comes to the centre
const seeded = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export class Dawn {
  constructor(el, word) {
    Object.assign(this, { el, word, p: 0, want: 0, t: 0, heat: 0, gone: 0, last: performance.now() }); this.c = el.querySelector('canvas'); this.x = this.c.getContext('2d'); this.o = document.createElement('canvas'); this.g = this.o.getContext('2d'); Object.assign(this, weave());
    const r = seeded(11); this.stars = Array.from({ length: 330 }, (_, i) => { const x = r(), band = i > 150; return { x, y: band ? clamp(.62 - x * .5 + (r() + r() + r() - 1.5) * .22) : r() ** 1.25, s: band ? .3 + r() * .4 : .4 + r() ** 5 * 1.3, w: .5 + r() * 1.9, f: r() * TAU, warm: r() > .7, b: band ? .55 : 1 }; }); this.shaft = this.rays(); this.dot = this.bead(); this.glints = Array.from({ length: 90 }, () => ({ x: r() + r() + r() - 1.5, d: r() ** 1.5, l: 4 + r() * 20, w: 1 + r() * 2.4, f: r() * TAU })); this.motes = Array.from({ length: 64 }, () => ({ a: r() * TAU, l: 5 + r() * 6, f: r(), s: .5 + r() * .9, w: .5 + r() * .8 })); this.sparks = Array.from({ length: 110 }, () => ({ a: r() * TAU, v: .35 + r() * 1.5, s: .5 + r() * 1.1, u: r() }));
    this.fit = () => this.size(); addEventListener('resize', this.fit); this.size(); document.fonts.load('40px Ruqaa', word).then(() => { this.ink = 1; this.inkAt = this.t; }, () => { }); this.tick = () => { if (this.gone >= 1) return; this.frame(); requestAnimationFrame(this.tick); }; this.tick();
  }
  size() {
    const k = this.k = Math.min(2, devicePixelRatio || 1), W = this.W = innerWidth, H = this.H = innerHeight; this.c.width = W * k; this.c.height = H * k; this.R = Math.min(H * .262, W * .37, 290); this.sea = H * .668; this.cy = Math.max(H * .385, this.sea - this.R * 1.55 - 40); if (this.sea - this.cy < this.R * 1.09) this.cy = this.sea - this.R * 1.09; this.lettered = null; this.box = Math.ceil(this.R * 1.28); this.o.width = this.o.height = this.box * 2 * k;
    const x = this.x, sky = this.sky = x.createLinearGradient(0, 0, 0, this.sea); sky.addColorStop(0, '#040a1c'); sky.addColorStop(.55, '#091632'); sky.addColorStop(1, '#13233f'); const w = this.water = x.createLinearGradient(0, this.sea, 0, H); w.addColorStop(0, '#0e1b33'); w.addColorStop(.35, '#071126'); w.addColorStop(1, '#040916');
  }
  // how far the loading has come, 0 to 1
  to(p) { this.want = Math.max(this.want, p); this.el.setAttribute('aria-valuenow', Math.round(this.want * 100)); }
  // resolves once the last lines have met and the light is about to open
  done() { this.to(1); return new Promise(f => this.ready = f); }
  part(g, s, from, to) { let d = 0, on = 0; for (let i = 0; i < s.seg.length; i++) { const l = s.seg[i], a = clamp((from - d) / l), z = clamp((to - d) / l), p = s.pts[i], q = s.pts[i + 1]; if (z > a) { if (!on) g.moveTo(p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a); on = [p[0] + (q[0] - p[0]) * z, p[1] + (q[1] - p[1]) * z]; g.lineTo(...on); } d += l; } return on; }
  rosette() {
    const { g, k, box, R, p, t, heat, end } = this, u = R / RIM, T = p * end * 1.04, tips = []; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, this.o.width, this.o.height); g.translate(box * k, box * k); g.scale(k, k);
    g.globalCompositeOperation = 'lighter'; const halo = g.createRadialGradient(0, 0, 0, 0, 0, box), a = .05 + .20 * p + .34 * heat; halo.addColorStop(0, `rgba(255,190,96,${a})`); halo.addColorStop(.38, `rgba(240,146,66,${a * .42})`); halo.addColorStop(1, 'rgba(220,120,60,0)'); g.fillStyle = halo; g.fillRect(-box, -box, box * 2, box * 2);
    g.save(); g.rotate(t * .035); g.lineCap = g.lineJoin = 'round';
    // the rim closes from the bottom, both ways round, and says exactly how far things are
    const far = Math.PI * clamp(p * 1.02); for (const [r, w, al] of [[1.022, 1.15, .9], [1.082, .7, .45]]) { g.lineWidth = w; g.strokeStyle = '#eebc74'; g.globalAlpha = .13; g.beginPath(); g.arc(0, 0, R * r, 0, TAU); g.stroke(); g.globalAlpha = al; g.beginPath(); g.arc(0, 0, R * r, Math.PI / 2 - far, Math.PI / 2 + far); g.stroke(); }
    g.fillStyle = '#ffd898'; for (let i = 0; i < 48; i++) { const b = i / 48 * TAU, d = Math.abs(Math.atan2(Math.sin(b), Math.cos(b))); g.globalAlpha = d < far ? i % 4 ? .55 : .95 : .13; g.beginPath(); g.arc(Math.cos(b + Math.PI / 2) * R * 1.052, Math.sin(b + Math.PI / 2) * R * 1.052, i % 4 ? .8 : 1.45, 0, TAU); g.fill(); }
    // the lattice
    g.beginPath(); g.arc(0, 0, R * 1.022, 0, TAU); g.clip(); g.scale(u, u); const calm = [], live = [];
    for (const s of this.S) { const a = Math.max(0, T - s.a.t) * s.v, b = Math.max(0, T - s.b.t) * s.v; if (!a && !b) continue; const whole = a + b >= s.len, h = whole ? Math.max(Math.exp(-(T - s.done) / (end * .07)), heat * soft(0, .5, 1 - s.r / RIM + heat * .8)) : 1, dim = .5 + .5 * soft(1, .4, s.r / RIM); h < .03 ? (calm[Math.round(dim * 8)] ??= []).push(s) : live.push([s, whole, a, b, h, dim]); }
    for (const [w, style, al] of [[h => 15 * h, '#ff8a2a', h => .035 * h], [h => 5 + 4 * h, '#ff9430', h => .035 + .05 * h], [h => 2.6 + 2.4 * h, '#ff9c3a', h => .06 + .16 * h], [h => 1.1 + .5 * h, '#e8a141', h => .74 + .26 * h], [h => .42 + .85 * h, '#ffe3a6', h => .26 + .74 * h]]) {
      g.strokeStyle = style; g.lineWidth = w(0) / u; if (al(0)) calm.forEach((l, d) => { g.globalAlpha = al(0) * d / 8; g.beginPath(); for (const s of l) this.part(g, s, 0, s.len); g.stroke(); });
      for (const [s, whole, a, b, h, dim] of live) { g.lineWidth = w(h) / u; g.globalAlpha = al(h) * dim; g.beginPath(); if (whole) this.part(g, s, 0, s.len); else { if (a) this.part(g, s, 0, a); if (b) this.part(g, s, s.len - b, s.len); } g.stroke(); }
    }
    for (const [s, whole, a, b, , dim] of live) if (!whole) { g.beginPath(); if (a) tips.push([this.part(g, s, 0, a), dim]); if (b) tips.push([this.part(g, { pts: [...s.pts].reverse(), seg: [...s.seg].reverse() }, 0, b), dim]); }
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, z = .42 + .3 * heat, x = Math.cos(a) * (2 * APO + 1), y = Math.sin(a) * (2 * APO + 1); g.globalAlpha = soft(.12, .5, p) * (.42 + .5 * heat + .1 * Math.sin(t * 1.7 + i)); g.drawImage(this.dot, x - z, y - z, z * 2, z * 2); } // a small light in each of the six
    for (const [q, d] of tips) if (q) { const r = 15 / u; g.globalAlpha = d; g.drawImage(this.dot, q[0] - r, q[1] - r, r * 2, r * 2); }
    g.restore();
    if (this.ink) { const w = this.lettered ||= this.letter(), on = soft(0, 1.6, t - this.inkAt) * (.35 + .65 * soft(.25, 1, p)), q = box * k; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = on; g.drawImage(w, q - w.width / 2, q - w.height / 2); if (heat) { g.globalAlpha = on * heat * .8; g.drawImage(w, q - w.width / 2, q - w.height / 2); } }
  }
  // the word and its glow, drawn once
  letter() {
    const z = this.R * .172 * this.k, w = document.createElement('canvas'), g = w.getContext('2d'); w.width = w.height = Math.ceil(z * 5); g.font = `${z}px Ruqaa`; g.direction = 'rtl'; g.textAlign = 'center'; g.fillStyle = '#ffe9bf'; g.shadowColor = 'rgba(255,170,72,.95)'; const m = g.measureText(this.word), x = w.width / 2 + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y = w.height / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    for (const b of [1.1, .35]) { g.shadowBlur = z * b; g.fillText(this.word, x, y); } return w;
  }
  // a soft point of light, used for everything that shines
  bead() { const n = 64, w = document.createElement('canvas'), g = w.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); w.width = w.height = n; for (const [a, c] of [[0, 'rgba(255,246,224,1)'], [.10, 'rgba(255,232,186,.85)'], [.26, 'rgba(255,190,104,.32)'], [.55, 'rgba(255,150,64,.08)'], [1, 'rgba(255,130,50,0)']]) q.addColorStop(a, c); g.fillStyle = q; g.fillRect(0, 0, n, n); return w; }
  // uneven rays of light, drawn once and then only turned
  rays() {
    const n = 640, w = document.createElement('canvas'), g = w.getContext('2d'), r = seeded(5); w.width = w.height = n; g.translate(n / 2, n / 2); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) { const a = i / 46 * TAU + r() * .1, h = .012 + r() * .05, l = n / 2 * (.55 + r() * .45), q = g.createRadialGradient(0, 0, 0, 0, 0, l), v = .10 + r() * .22; q.addColorStop(0, `rgba(255,190,110,${v})`); q.addColorStop(.5, `rgba(255,168,92,${v * .34})`); q.addColorStop(1, 'rgba(255,150,80,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - h) * l, Math.sin(a - h) * l); g.lineTo(Math.cos(a + h) * l, Math.sin(a + h) * l); g.fill(); }
    const s = document.createElement('canvas'), z = s.getContext('2d'); s.width = s.height = n; z.filter = 'blur(5px)'; z.drawImage(w, 0, 0); return s;
  }
  frame() {
    const n = performance.now(), dt = Math.min(.09, (n - this.last) / 1000), { x, k, W, H, R, cy, sea } = this; this.last = n; this.t += dt; const t = this.t;
    // the drawing keeps an even hand: it follows the loading, and never rushes past in less than three seconds
    this.p = Math.min(this.want, this.p + Math.min(dt * .42, dt * .05 + (this.want - this.p) * (1 - Math.exp(-dt * 2.6)))); if (this.ready && this.p > .999) { this.p = 1; this.heat = Math.min(1, this.heat + dt / 1.1); if (this.heat > .72 && !this.off) { this.off = 1; this.ready(); this.el.classList.add('open'); } } if (this.off) { this.gone = Math.min(1, this.gone + dt / 2.6); if (this.gone >= 1) { removeEventListener('resize', this.fit); this.el.remove(); return; } }
    const p = this.p, warm = soft(0, 1, p), h = soft(0, 1, this.heat), out = soft(0, 1, this.gone); this.rosette();
    x.setTransform(k, 0, 0, k, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.fillStyle = this.sky; x.fillRect(0, 0, W, sea + 1); x.fillStyle = this.water; x.fillRect(0, sea, W, H - sea);
    // first light along the horizon
    x.globalCompositeOperation = 'lighter'; const glow = (rx, ry, y, c, a) => { x.save(); x.translate(W / 2, y); x.scale(rx, ry); const q = x.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(.45, `rgba(${c},${a * .36})`); q.addColorStop(1, `rgba(${c},0)`); x.fillStyle = q; x.fillRect(-1, -1, 2, 2); x.restore(); };
    glow(W * .78, H * .30, sea, '214,122,72', .10 + .30 * warm); glow(W * .5, H * .055, sea, '255,184,112', .06 + .30 * warm); glow(R * 2.8, R * 2.8, cy, '76,92,168', .20); { const l = R * (3.1 + .5 * out), a = (.16 + .5 * warm + .34 * h) * (1 - out); for (const [w, v] of [[.021, 1], [-.013, .7]]) { x.save(); x.translate(W / 2, cy); x.rotate(t * w); x.globalAlpha = a * v; x.beginPath(); x.drawImage(this.shaft, -l, -l, l * 2, l * 2); x.restore(); } x.globalAlpha = 1; }
    for (const s of this.stars) { const y = s.y * sea * .97, b = s.b * (.35 + .65 * Math.sin(t * s.w + s.f) ** 2) * soft(sea, sea * .55, y) * (.95 - .3 * warm); if (b < .03) continue; x.globalAlpha = b; x.fillStyle = s.warm ? '#ffdfb0' : '#dfe9ff'; x.beginPath(); x.arc(s.x * W, y, s.s, 0, TAU); x.fill(); if (s.s > 1.1) { x.globalAlpha = b * .5; const l = s.s * 5.5 * (.6 + .4 * Math.sin(t * s.w + s.f)); x.fillRect(s.x * W - l, y - .3, l * 2, .6); x.fillRect(s.x * W - .3, y - l, .6, l * 2); } }
    // twelve small stars stand round it, and light in pairs from the water up
    for (let i = 0; i < 12; i++) { const q = i / 11 * 2 - 1, a = -Math.PI / 2 + q * 2.02, r = R * (1.40 + .5 * out), px = W / 2 + Math.cos(a) * r, py = cy + Math.sin(a) * r, on = soft(0, .1, p - (1 - Math.abs(q)) * .9), f = on * (.8 + .2 * Math.sin(t * 2 + i)) * (1 - out); if (py > sea - 4) continue; x.fillStyle = '#ffe3ad'; x.globalAlpha = .2 * (1 - out) + .8 * f; const l = 1.2 + 6.5 * f; x.beginPath(); for (let j = 0; j < 8; j++) { const b = j * Math.PI / 4, e = j % 2 ? l * .16 + .5 : l; x.lineTo(px + Math.cos(b) * e, py + Math.sin(b) * e); } x.fill(); if (f > .02) { x.globalAlpha = .7 * f; x.drawImage(this.dot, px - 13, py - 13, 26, 26); } }
    const D = this.box, z = 1 + .55 * out; x.globalAlpha = 1 - out; x.drawImage(this.o, W / 2 - D * z, cy - D * z, D * 2 * z, D * 2 * z);
    // its reflection, broken by the slow water
    const deep = H - sea, step = 1.5; for (let d = 0; d < deep; d += step) { const sy = (sea - d - cy + D) * k; if (sy < 0) break; const f = d / deep, a = (.44 * (1 - f) ** 1.5) * (1 - out); if (sy + step * k > this.o.height || a < .01) continue; const wob = (Math.sin(d * .19 - t * 1.5) * .9 + Math.sin(d * .071 + t * .9) * 2.1) * (.35 + f * 5.5); x.globalAlpha = a * (.72 + .28 * Math.sin(d * .55 - t * 2.2)); x.drawImage(this.o, 0, sy, D * 2 * k, step * k, W / 2 - D + wob, sea + d, D * 2, step); }
    // a path of light over the water towards the visitor
    glow(R * .95, deep * .95, sea, '255,176,98', .22 * warm * (1 - out)); for (const q of this.glints) { const d = 5 + q.d * deep * .9, b = Math.max(0, Math.sin(t * q.w + q.f)) ** 3 * (1 - q.d * .75) * (.12 + .75 * warm) * (1 - out); if (b < .02) continue; const w = q.l * (1.6 + q.d * 3.4), e = 3 + q.d * 5; x.globalAlpha = b; x.drawImage(this.dot, W / 2 + q.x * R * (.55 + q.d * .9) - w / 2, sea + d - e / 2, w, e); }
    x.globalAlpha = .10 + .34 * warm; const line = x.createLinearGradient(W / 2 - W * .42, 0, W / 2 + W * .42, 0); line.addColorStop(0, 'rgba(255,190,120,0)'); line.addColorStop(.5, 'rgba(255,206,146,1)'); line.addColorStop(1, 'rgba(255,190,120,0)'); x.fillStyle = line; x.fillRect(W * .08, sea - .5, W * .84, 1);
    // motes are drawn in from the dark and settle on the rim; when it opens they are let go
    for (const m of this.motes) { const q = (t / m.l + m.f) % 1, r = R * (1.1 + 1.5 * (1 - q) ** 1.6), a = m.a + q * 1.5 + t * .02, mx = W / 2 + Math.cos(a) * r * 1.25, my = cy + Math.sin(a) * r * .95; if (my > sea - 3) continue; x.globalAlpha = Math.sin(q * Math.PI) ** 1.4 * .85 * (.6 + .4 * Math.sin(t * 5 * m.w + m.f * 40)) * (1 - out) * (.35 + .65 * warm); x.drawImage(this.dot, mx - m.s * 5, my - m.s * 5, m.s * 10, m.s * 10); }
    if (this.heat > .5) { const e = clamp((this.heat - .5) / .5 * .22 + this.gone); for (const s of this.sparks) { const r = R * (.25 + s.v * 2.1 * (1 - (1 - e) ** 2.4)), a = s.a + e * .5; x.globalAlpha = clamp((e * 9)) * (1 - e) ** 1.6 * (.5 + .5 * Math.sin(t * 9 + s.u * 50) ** 2); const z = s.s * 6; x.drawImage(this.dot, W / 2 + Math.cos(a) * r - z, cy + Math.sin(a) * r * .92 - e * e * 30 - z, z * 2, z * 2); } }
    if (h > 0) glow(R * (1.5 + 2.4 * out), R * (1.5 + 2.4 * out), cy, '255,206,136', .40 * h * (1 - out));
  }
}
