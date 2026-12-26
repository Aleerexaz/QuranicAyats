// The realm: a mirror sea under a living sky, a gate, a sun of gold filigree, floating gardens, and one sealed letter.
import * as T from '../vendor/three.min.js';
import * as G from './glsl.js';
import { THRESHOLD } from './skies.js';

const lin = h => new T.Color(h).convertSRGBToLinear ? new T.Color().setStyle(h, T.SRGBColorSpace) : new T.Color(h);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
// scenery, then envelope and letter, each as a share of the screen's own pixels. The picture itself is always finished at full size
const LEVELS = [[.42, .6], [.5, .72], [.6, .85], [.7, 1], [.8, 1], [.9, 1], [1, 1]];
const COLS = ['uZen', 'uMid', 'uHor', 'uSun', 'uSea', 'uCBack', 'uCTop', 'uCLow'];

export class Realm {
  constructor(canvas, img, { lite = false } = {}) {
    this.lite = lite; this.canvas = canvas;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false });
    r.outputColorSpace = T.LinearSRGBColorSpace; r.toneMapping = T.NoToneMapping; r.autoClear = false; r.debug.checkShaderErrors = false;
    this.level = lite ? 4 : 5; // how finely the scene is drawn. main.js moves it to suit the device
    const v3 = () => new T.Vector3();
    // uniforms shared by every material
    this.u = { uTime: { value: 0 }, uClip: { value: -99 }, uVoice: { value: 0 }, uWake: { value: 1 }, uSunDir: { value: new T.Vector3(0, .06, -1).normalize() }, uLamp: { value: new T.Vector3(-3, 6, 9) }, uLampCol: { value: new T.Vector3(1, .80, .52) }, uCam: { value: v3() }, uPx: { value: 800 }, uPtr: { value: new T.Vector4(0, -50, 0, 0) } };
    for (const c of COLS) this.u[c] = { value: v3() };
    this.bakeNoise(); canvas.addEventListener('webglcontextrestored', () => this.bakeNoise());
    // the live, animated state. main.js moves these with gsap
    this.s = { x: 0, y: 2.35, z: 48.5, ty: 3.35, yaw: 0, pitch: 0, sway: 1, wake: .30, focus: 0, bloom: .15, ray: .55, flash: 0, exp: .94, vig: .42, stars: .2, veil: .5,
      door: 0, doorGlow: 1, sun: 1, sunLit: .35, sunDraw: 1, envY: 0, envX: 0, envZ: 0, envS: 1, envRY: 0, envRX: 0, envFade: 1, flap: 0, curl: 0, open: 0, hot: 0, burn: 0, glow: .4, sheen: -2, 
      rise: 0, fly: 0, turn: 0, spin: 0, page: 0, pageLight: 1, sparkP: 0, sparkOut: 0, burst: 0, sparkOn: 0, chart: 0, chartI: 0, sel: -9, comet: -1, sea: .35 };
    this.flashCol = new T.Vector3(1, .86, .60);
    this.ptr = { x: -.5, y: .5, tx: -.5, ty: .5, on: 0 }; this.drops = Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)); this.di = 0;
    this.world = new T.Scene(); this.front = new T.Scene(); this.cam = new T.PerspectiveCamera(40, 1, .1, 900); this.mcam = new T.PerspectiveCamera(); this.mcam.matrixAutoUpdate = false;
    this.world.matrixWorldAutoUpdate = this.front.matrixWorldAutoUpdate = true;
    this.tex = {}; for (const [k, i] of Object.entries(img)) this.tex[k] = this.mkTex(i, k);
    this.mouse = new T.Vector3();
    this.buildWorld(); this.buildEnvelope(); this.buildLetter(); this.buildChart(); this.buildPost();
    this.mood = null; this.resize();
  }
  bakeNoise() {
    const r = this.r, scene = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), m = new T.ShaderMaterial({ vertexShader: G.FS, fragmentShader: G.BAKE, uniforms: { uSum: { value: 0 } }, depthTest: false, depthWrite: false, blending: T.NoBlending }), q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; scene.add(q);
    const draw = (sum, n, o) => { const t = new T.WebGLRenderTarget(n, n, { type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: false, ...o }); m.uniforms.uSum.value = sum; r.setRenderTarget(t); r.render(scene, cam); r.setRenderTarget(null); return t.texture; };
    this.u.tNoise = { value: draw(0, 256, { minFilter: T.NearestFilter, magFilter: T.NearestFilter }) }; this.u.tFbm = { value: draw(1, 1024, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.MirroredRepeatWrapping, wrapT: T.MirroredRepeatWrapping }) };
    m.dispose(); q.geometry.dispose();
  }
  mkTex(i, k) {
    const t = new T.Texture(i); t.colorSpace = T.NoColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = this.lite ? 2 : 6; t.premultiplyAlpha = false;
    if (k === 'liner') t.wrapS = t.wrapT = T.RepeatWrapping; if (k === 'edge') t.wrapS = T.RepeatWrapping; if (k === 'door') t.wrapT = T.MirroredRepeatWrapping;
    t.needsUpdate = true; return t;
  }
  mat(sh, un = {}, o = {}) {
    const uniforms = { ...this.u }; for (const k in un) uniforms[k] = (un[k] && un[k].value !== undefined && Object.keys(un[k]).length === 1) ? un[k] : { value: un[k] };
    return new T.ShaderMaterial({ vertexShader: sh.v, fragmentShader: sh.f, uniforms, transparent: true, depthWrite: false, depthTest: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, side: T.DoubleSide, ...o });
  }
  add(scene, geo, mat, order, pos) { const m = new T.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false; if (pos) m.position.set(...pos); scene.add(m); return m; }

  /* ================= world ================= */
  buildWorld() {
    const W = this.world, X = this.tex, rnd = mulberry(7);
    this.sky = this.add(W, new T.PlaneGeometry(1, 1).constructor && sphere(400), this.mat(G.SKY, { uStars: .3, uVeil: .5 }, { side: T.BackSide }), 1.5); // after the sea, so no sky is painted where water will cover it
    // sea
    this.uRM = new T.Matrix4(); this.seaMat = this.mat(G.SEA, { uRM: this.uRM, tRef: null, uDrop: this.drops, uGlow: .5 }, { depthWrite: true });
    const sg = new T.PlaneGeometry(900, 900); sg.rotateX(-Math.PI / 2); this.sea = this.add(W, sg, this.seaMat, 1);
    // clouds: far banks, middle towers, near veils. x, y, z, width, tile, haze
    const C = []; const c = (x, y, z, w, t, h) => C.push([x, y, z, w, t, h, rnd() > .5 ? 1 : -1, rnd()]);
    for (let i = 0; i < 15; i++) { const a = (i - 7) / 7; c(a * 205 + (rnd() - .5) * 14, -.6, -190 + rnd() * 30, 58 + rnd() * 30, [1, 3, 4, 2, 0][i % 5], .66 + rnd() * .12); }
    for (let i = 0; i < 11; i++) { const a = (i - 5) / 5; if (Math.abs(a) < .1) continue; c(a * 118 + (rnd() - .5) * 8, -.4, -120 + rnd() * 24, 40 + rnd() * 20, [0, 1, 4, 3, 2][i % 5], .42 + rnd() * .1); }
    for (const [x, y, z, w, t, h] of [[-38, -.3, -72, 34, 4, .24], [40, -.3, -76, 38, 0, .26], [-24, -.3, -50, 21, 1, .12], [27, -.3, -52, 23, 3, .13], [-60, -.3, -60, 34, 0, .2], [64, -.3, -62, 36, 4, .22],
      [-15.5, -.15, -30, 10, 2, .03], [17, -.15, -32, 11, 1, .03], [-23, 14.5, -66, 22, 5, .3], [30, 19, -84, 30, 5, .4], [-46, 24, -110, 44, 5, .5], [8, 27, -120, 40, 5, .5]]) c(x, y, z, w, t, h);
    this.placeable = []; const isl = [[-16.4, 4.0, -44, 14.5, 0, .06, 0], [19.8, 5.4, -54, 17, 2, .12, 0], [-41, 9.5, -92, 19, 1, .36, 1], [44, 13, -112, 21, 0, .46, 1], [13.5, 12.5, -128, 12, 1, .52, 0]];
    this.isles = isl.map(([x, y, z, w, k, hz, fl], i) => { const m = this.add(W, new T.PlaneGeometry(1, 1), this.mat(G.ISLE, { tMap: X['isl' + k], uHaze: hz, uFlip: fl }), 6 + (z + 130) / 130, [x, y + w * .20, z]); m.scale.set(w, w, 1); m.userData = { x, y: y + w * .20, w, ph: i * 1.7 }; return m; });
    // clouds that carry the gardens
    for (const [x, y, z, w] of isl) { c(x - w * .16, y - w * .27, z + 1.4, w * .80, 3, .10 + -z * .0034); c(x + w * .20, y - w * .30, z + 1.8, w * .70, 1, .10 + -z * .0034); }
    // clouds along the approach
    for (const [x, y, z, w, t] of [[-10, -.2, 26, 11, 1], [10.5, -.2, 23, 12, 3], [-9.5, -.2, 13, 9, 2], [10, -.2, 11, 9, 1], [-12.5, -.25, 38, 13, 4], [13, -.25, 37, 13, 0], [-8.4, -.2, 1.5, 6.4, 3], [8.8, -.2, 0, 6.8, 2]]) c(x, y, z, w, t, 0);
    this.cloudList = C.sort((a, b) => a[2] - b[2]);
    // drawn in two passes so gardens sit between far and near banks
    const mk = (L, order) => { const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1)); g.instanceCount = L.length; const A = new Float32Array(L.length * 4), B = new Float32Array(L.length * 4); L.forEach((q, i) => { A.set(q.slice(0, 4), i * 4); B.set(q.slice(4), i * 4); }); g.setAttribute('aA', new T.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new T.InstancedBufferAttribute(B, 4)); const m = this.add(W, g, this.cloudMat, order); m.userData.base = A.slice(); this.clouds.push(m); return m; };
    this.cloudMat = this.mat(G.CLOUD, { tMap: X.clouds }); this.clouds = [];
    const cuts = [-1e9, -80, -53, -43.9, -16.5, -5.5, 24.5, 1e9], ord = [3, 6.5, 6.8, 7.4, 12.5, 16, 26]; for (let i = 0; i < ord.length; i++) { const L = this.cloudList.filter(q => q[2] > cuts[i] && q[2] <= cuts[i + 1]); if (L.length) mk(L, ord[i]); }
    // the shamsa
    this.sun = new T.Group(); this.sun.position.set(0, 4.05, -16); W.add(this.sun);
    const L = (k, rad, z, o, u = {}) => { const m = new T.Mesh(new T.PlaneGeometry(2, 2), this.mat(G.LEAF, { tMap: X[k], uMirror: 0, uLit: .35, uAlpha: 1, uDraw: 1, uRad: rad, ...u })); m.scale.setScalar(rad); m.position.z = z; m.renderOrder = o; m.frustumCulled = false; this.sun.add(m); return m; };
    this.rings = [L('shamsaD', 11.8, -3.2, 8, { uLit: .5 }), L('shamsaC', 8.4, -2.1, 9), L('shamsaB', 6.0, -1.0, 10), L('shamsaA', 3.65, 0, 11)];
    this.sunGlow = this.add(W, new T.PlaneGeometry(2, 2), this.mat({ v: G.PLAIN_V, f: G.GLOW_F }, { uI: .8, uRays: 1 }), 7.9, [0, 4.05, -20]); this.sunGlow.scale.setScalar(15);
    // architecture
    this.gate = this.arch(2.55, 3.25, .20); this.gate.position.z = 34; W.add(this.gate); this.arch2 = this.arch(3.1, 3.7, .22); this.arch2.position.z = 22; W.add(this.arch2);
    this.hero = this.arch(5.5, 3.7, .28); this.hero.position.z = 13.2; W.add(this.hero);
    this.doors = [1, -1].map(s => { const w = 2.55, sp = 3.25 / w, h = sp + 1.3; const g = new T.PlaneGeometry(w, w * h); g.translate(-s * w / 2 + 0, w * h / 2, 0); const p = new T.Group(); p.position.set(s * w, 0, 33.9); const m = new T.Mesh(g, this.mat(G.DOOR, { tMap: X.door, uSide: s, uGlowD: 1, uDim: new T.Vector2(h, sp) }, { depthWrite: true })); m.renderOrder = 23; m.frustumCulled = false; p.add(m); W.add(p); return p; });
    this.gateGlow = this.add(W, new T.PlaneGeometry(2, 2), this.mat({ v: G.PLAIN_V, f: G.GLOW_F }, { uI: .8, uRays: .4 }), 22, [0, 3.2, 33.2]); this.gateGlow.scale.set(5.5, 5.5, 1);
    // lamps
    const nl = this.lite ? 8 : 11, lp = new Float32Array(nl * 4); for (let i = 0; i < nl; i++) { const s = i % 2 ? 1 : -1, z = 31 - i * 1.6 + rnd(); const x = s * (2.9 + rnd() * 2.4 + Math.max(0, (12 - z)) * .16); lp.set([x, 1.0 + rnd() * 2.6, z, rnd()], i * 4); }
    const prof = [[0, .62], [.012, .60], [.012, .42], [.05, .40], [.07, .33], [.05, .30], [.055, .22], [.13, .12], [.17, .0], [.155, -.12], [.09, -.24], [.045, -.30], [.075, -.35], [.05, -.40], [.0, -.46]].map(p => new T.Vector2(p[0], p[1]));
    const lg = inst(new T.LatheGeometry(prof, 18), lp, nl); this.lamps = this.add(W, lg, this.mat(G.LAMP, {}, { depthWrite: true, side: T.FrontSide }), 14);
    this.halos = this.add(W, inst(new T.PlaneGeometry(2, 2), lp, nl), this.mat(G.HALO, { uSize: 1.15, uI: 1.1 }), 15);
    // gold dust and petals
    const nd = this.lite ? 700 : 1700, dp = new Float32Array(nd * 3), ds = new Float32Array(nd * 3); for (let i = 0; i < nd * 3; i++) { dp[i] = rnd() * 60; ds[i] = rnd(); }
    const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(dp, 3)); dg.setAttribute('aS', new T.BufferAttribute(ds, 3)); const pt = new T.Points(dg, this.mat(G.DUST)); pt.frustumCulled = false; pt.renderOrder = 30; W.add(pt); this.dust = pt;
    const np = this.lite ? 14 : 26, pp = new Float32Array(np * 4), pk = new Float32Array(np); for (let i = 0; i < np; i++) { pp.set([rnd() * 40, rnd() * 20, rnd() * 40, rnd()], i * 4); pk[i] = rnd(); }
    const pg = inst(new T.PlaneGeometry(1, 1, 4, 4), pp, np); pg.setAttribute('aK', new T.InstancedBufferAttribute(pk, 1)); this.petals = this.add(W, pg, this.mat(G.PETAL), 29);
  }
  // a freestanding cusped arch: alabaster ribs, gold beading, and lace in the spandrels
  arch(w, sp, cr) {
    const g = new T.Group(), st = this.stone ||= this.mat(G.STONE, {}, { depthWrite: true });
    const C = .345, curve = (n, off, cusps, amp) => { const R = 1 + C, a1 = Math.acos(C / R), P = []; for (let i = -n; i <= n; i++) { const s = 1 - Math.abs(i) / n, sg = i < 0 ? 1 : -1, a = s * a1, q = Math.abs(Math.cos(Math.PI * cusps * s)), r = R + off - amp * Math.pow(1 - q, 1.6); P.push([sg * (-C + r * Math.cos(a)) * w, sp + r * Math.sin(a) * w]); } return P; };
    const sweep = (P, prof, o) => { // prof: [n, z, gold]
      const pos = [], gl = [], ix = [], m = prof.length; for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const nx = ty, ny = -tx; for (const [n, z, k] of prof) { pos.push(P[i][0] - nx * n, P[i][1] - ny * n, z); gl.push(k); } }
      for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < m - 1; j++) { const k = i * m + j; ix.push(k, k + 1, k + m, k + 1, k + m + 1, k + m); }
      const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); q.setAttribute('aG', new T.BufferAttribute(new Float32Array(gl), 1)); q.setAttribute('uv', new T.BufferAttribute(new Float32Array(gl.length * 2), 2)); q.setIndex(ix); q.computeVertexNormals(); const me = new T.Mesh(q, st); me.renderOrder = o; me.frustumCulled = false; g.add(me);
    };
    const k = cr / .27, rd = (n0, z0, r, gd, a0 = Math.PI, a1 = 0, s = 7) => Array.from({ length: s }, (_, i) => { const a = lerp(a0, a1, i / (s - 1)); return [n0 + Math.cos(a) * r, z0 + Math.sin(a) * r, gd]; });
    sweep(curve(150, 0, 5, .085), [[0, -.30 * k, 0], [0, .16 * k, 0], ...rd(.05 * k, .16 * k, .05 * k, 1), [.12 * k, .10 * k, 0], ...rd(.24 * k, .10 * k, .10 * k, 0), [.36 * k, .06 * k, 0], ...rd(.41 * k, .06 * k, .045 * k, 1), [.47 * k, -.20 * k, 0]], 13);
    const lace = new T.Mesh(new T.PlaneGeometry(3 * w, 1.75 * w), this.mat(G.LEAF, { tMap: this.tex.lace, uMirror: 1, uLit: .16, uAlpha: 1, uDraw: 1, uRad: 3 })); lace.position.set(0, sp + .875 * w, -.02); lace.renderOrder = 12.8; lace.frustumCulled = false; g.add(lace); g.userData.lace = lace;
    // paired columns with lotus capitals
    const h = sp, pr = [[1.75, 0, 0], [1.75, .10, 0], [1.55, .14, 0], [1.62, .20, 1], [1.45, .28, 1], [1.2, .34, 0], [1.28, .42, 0], [1.02, .52, 0], [.92, h * .45, 0], [.84, h - .95, 0], [.98, h - .92, 1], [1.02, h - .88, 1], [.86, h - .84, 1], [.88, h - .78, 0], [1.0, h - .60, 0], [1.35, h - .42, 0], [1.42, h - .36, 1], [1.18, h - .32, 1], [1.30, h - .24, 0], [1.62, h - .12, 0], [1.70, h - .10, 1], [1.70, h - .02, 1], [1.5, h, 0], [0, h + .01, 0]];
    const lg = new T.LatheGeometry(pr.flatMap((p, i) => { const q = new T.Vector2(p[0] * cr * .72, p[1]); return [q]; }), 28), n = lg.attributes.position.count, gl = new Float32Array(n); for (let i = 0; i < n; i++) gl[i] = pr[i % pr.length][2]; lg.setAttribute('aG', new T.BufferAttribute(gl, 1));
    for (const s of [1, -1]) for (const [dx, dz] of [[1.055, 0], [1.40, 0]]) { const m = new T.Mesh(lg, st); m.position.set(s * dx * w, 0, dz - .02); m.renderOrder = 13; m.frustumCulled = false; g.add(m); }
    g.userData.w = w; return g;
  }

  /* ================= envelope ================= */
  buildEnvelope() {
    const F = this.front, X = this.tex, S = 2; this.env = new T.Group(); F.add(this.env); this.envIn = new T.Group(); this.env.add(this.envIn); this.envIn.scale.setScalar(S);
    const un = { tMap: X.body, tLiner: X.liner, uOpen: 0, uSheen: -2, uFade: 1, uTh: 0, uK: 0 }; this.eu = {}; for (const k of ['uOpen', 'uSheen', 'uFade', 'uTh', 'uK']) this.eu[k] = { value: un[k] };
    const m = (part, flap, tMap, o = {}) => this.mat({ v: G.ENV_V, f: G.ENV_F }, { tMap, tLiner: X.liner, uPart: part, uFlap: flap, ...this.eu }, { depthWrite: true, ...o });
    const add = (geo, mat, o, z) => { const q = new T.Mesh(geo, mat); q.position.z = z; q.renderOrder = o; q.frustumCulled = false; this.envIn.add(q); return q; };
    const pl = new T.PlaneGeometry(1.5, 1); add(pl, m(0, 0, X.body), 40, -.012); this.pocket = add(pl, m(1, 0, X.body), 44, .012);
    // flap grid follows the drawn outline
    const P = FLAP, rows = 56, pos = [], uv = [], ix = [], top = 0, tip = .655; for (let j = 0; j <= rows; j++) { const y = tip * j / rows; const hw = widthAt(P, y); for (let i = 0; i <= 12; i++) { const x = hw * (i / 6 - 1); pos.push(x, -y, .016); uv.push(x / 1.5 + .5, 1 - y * 1024 / 704); } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < 12; i++) { const k = j * 13 + i; ix.push(k, k + 13, k + 1, k + 1, k + 13, k + 14); }
    const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); fg.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); fg.setIndex(ix);
    this.flapMat = m(2, 1, X.flap); this.flapMat.fragmentShader = this.flapMat.fragmentShader.replace('vec2 px=(vUv-vec2(.5,1.))*vec2(1.5,1.);', 'vec2 px=(vUv-vec2(.5,1.))*vec2(1.5,.6875);'); this.flap = add(fg, this.flapMat, 46, 0); this.flap.position.y = .5; this.flap.position.z = 0;
    this.sealMat = this.mat({ v: G.PAGE_V, f: G.SEAL_F }, { tMap: X.seal, uBurn: 0, uFade: 1, uHot: 0, uCurl: 0 }, { depthWrite: false }); this.seal = add(new T.PlaneGeometry(.30, .30), this.sealMat, 48, .03);
    this.innerGlow = this.mat({ v: G.PLAIN_V, f: G.GLOW_F }, { uI: 0, uRays: 1 }, { depthTest: true }); this.iglow = add(new T.PlaneGeometry(2.8, 2.8), this.innerGlow, 41, -.004); this.iglow.position.y = .30;
    this.backGlowM = this.mat({ v: G.PLAIN_V, f: G.GLOW_F }, { uI: .5, uRays: .8 }, { depthTest: false }); this.bglow = add(new T.PlaneGeometry(5, 5), this.backGlowM, 38, -.3);
  }
  /* ================= letter ================= */
  buildLetter() {
    const X = this.tex, F = this.front; this.letter = new T.Group(); F.add(this.letter); this.letter.matrixAutoUpdate = false; this.pg = { x: 0, y: 0, w: 1, h: 1, gap: 0, stack: false, split: .5, tile: 170 };
    const mk = (kind, o) => { const m = new T.Mesh(new T.PlaneGeometry(1, 1, 20, 20), this.mat({ v: G.PAGE_V, f: G.PAGE_F }, { tCorner: X.corner, tEdge: X.edge, tCrown: X.crown, tMedal: X.shamsaA, uSize: new T.Vector2(500, 600), uTile: 170, uKind: kind, uFade: 1, uLight: 1, uSpine: 0, uCrownOn: kind ? 0 : 1, uPtrPx: new T.Vector2(-999, -999), uCurl: 0, uHide: 0 }, { depthWrite: true })); m.renderOrder = o; m.frustumCulled = false; this.letter.add(m); m.matrixAutoUpdate = false; return m; };
    this.night = mk(0, 42); this.pearl = mk(1, 43);
    const N = this.sparkN = this.lite ? 4200 : 9000, g = new T.BufferGeometry(); this.sT = new T.BufferAttribute(new Float32Array(N * 3), 3); const R = new Float32Array(N * 4); for (let i = 0; i < R.length; i++) R[i] = Math.random();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aT', this.sT); this.sR = new T.BufferAttribute(R, 4); g.setAttribute('aR', this.sR);
    this.sparkMat = this.mat(G.SPARK, { uP: 0, uOut: 0, uBurst: 0, uFrom: new T.Vector3(0, 2.8, 0), uCamM: new T.Matrix4() }, { depthTest: false }); this.spark = new T.Points(g, this.sparkMat); this.spark.frustumCulled = false; this.spark.renderOrder = 60; this.spark.visible = false; F.add(this.spark);
    this.cometM = this.mat({ v: G.PLAIN_V, f: G.GLOW_F }, { uI: 3, uRays: 1 }, { depthTest: false }); this.comet = this.add(F, new T.PlaneGeometry(2, 2), this.cometM, 58); this.comet.visible = false;
  }
  /* ================= sky chart ================= */
  buildChart() {
    const n = 8, at = (i, r) => { const a = Math.PI / 2 - i * Math.PI / 4; return [Math.cos(a) * r, Math.sin(a) * r]; };
    const pos = [], uv = [], s = [], o = [], ix = []; const line = (a, b, w, s0, s1, op, seg = 24) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l * w, ny = dx / l * w; for (let i = 0; i <= seg; i++) { const t = i / seg, k = pos.length / 3; for (const q of [1, -1]) { pos.push(a[0] + dx * t + nx * q, a[1] + dy * t + ny * q, 0); uv.push(t, q * .5 + .5); s.push(lerp(s0, s1, t)); o.push(op); } if (i) ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } };
    for (let i = 0; i < n; i++) { const a = at(i * 3 % 8, 1), b = at((i * 3 + 3) % 8, 1); line(a, b, .030, i / n * .8, (i + 1) / n * .8, 1); }
    for (let i = 0; i < n; i++) line(at(i, 1), at(i + 2, 1), .022, .35 + i * .04, .5 + i * .04, .42);
    for (const [r, op] of [[1.0, .30], [.405, .5]]) for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2, b = (i + 1) / 96 * Math.PI * 2; line([Math.cos(a) * r, Math.sin(a) * r], [Math.cos(b) * r, Math.sin(b) * r], .016, i / 96, (i + 1) / 96, op, 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('aS', new T.BufferAttribute(new Float32Array(s), 1)); g.setAttribute('aO', new T.BufferAttribute(new Float32Array(o), 1)); g.setIndex(ix);
    this.chart = new T.Group(); this.chart.matrixAutoUpdate = false; this.front.add(this.chart); this.cu = { uDraw: { value: 0 }, uI: { value: 0 }, uSel: { value: -9 } };
    const l = new T.Mesh(g, this.mat(G.CHART_LINE, { uDraw: this.cu.uDraw, uI: this.cu.uI }, { depthTest: false })); l.renderOrder = 50; l.frustumCulled = false; this.chart.add(l);
    const P = new Float32Array(32); for (let i = 0; i < 8; i++) P.set([...at(i, 1), 0, i], i * 4);
    const nd = new T.Mesh(inst(new T.PlaneGeometry(2, 2), P, 8), this.mat(G.NODE, { uSize: .30, uDraw: this.cu.uDraw, uI: this.cu.uI, uSel: this.cu.uSel }, { depthTest: false })); nd.renderOrder = 51; nd.frustumCulled = false; this.chart.add(nd); this.chart.visible = false; this.cp = { x: 0, y: 0, r: 200 };
  }
  /* ================= post ================= */
  buildPost() {
    this.fs = new T.Mesh(new T.PlaneGeometry(2, 2)); this.fs.frustumCulled = false; this.fsS = new T.Scene(); this.fsS.add(this.fs); this.oc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const p = (f, un) => new T.ShaderMaterial({ vertexShader: G.FS, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(un).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, blending: T.NoBlending });
    const v2 = () => new T.Vector2(); this.pDown = p(G.DOWN, { tA: null, uPx: v2(), uKnee: 0 }); this.pUp = p(G.UP, { tA: null, tB: null, uPx: v2(), uMix: 1 }); this.pRay = p(G.RAYS, { tA: null, uC: v2(), uLen: .5, uFirst: 1, uAsp: 1.6 }); this.pMerge = p(G.MERGE, { tW: null, tF: null, uPx: v2() });
    this.pFinal = p(G.FINAL, { tW: null, tF: null, tBloom: null, tRays: null, tBlur: null, uFocus: 0, uBloom: .15, uRay: .6, uTime: 0, uFlash: 0, uFlashCol: this.flashCol, uExp: 1, uVig: .4, uRes: v2(), uTexel: v2() });
    const rt = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...o });
    const ss = this.lite ? 2 : 4; this.rtA = rt({ depthBuffer: true, samples: 2 }); this.rtB = rt({ depthBuffer: true }); this.rtW = this.rtA; this.rtF = rt({ depthBuffer: true, samples: ss }); this.rtR = rt({ depthBuffer: true }); this.rtM = rt();
    this.nb = 6; this.bd = Array.from({ length: 6 }, () => rt()); this.bu = Array.from({ length: 6 }, () => rt()); this.ry = [rt(), rt()]; this.bl = Array.from({ length: 4 }, () => rt()); this.blu = Array.from({ length: 4 }, () => rt());
  }
  // draw everything once behind the loading line, so no shader or texture has to be prepared in the middle of a movement
  async warm() {
    const s = this.s, keep = { ...s }; this.setMood(THRESHOLD); for (const t of Object.values(this.tex)) { this.r.initTexture(t); await breath(); }
    Object.assign(s, { page: 1, sparkOn: 1, sparkP: .5, burst: 1, chartI: 1, chart: .5, comet: .5, focus: .5, envFade: 1, open: 1, flap: .5, burn: .5, turn: .5, fly: .5, wake: 1 });
    for (const q of [this.world, this.front]) { q.traverse(o => { o.userData.v0 = o.visible; o.visible = true; }); try { await this.r.compileAsync(q, this.cam); } catch { } q.traverse(o => { o.visible = o.userData.v0; }); }
    for (const m of [this.pDown, this.pUp, this.pRay, this.pMerge, this.pFinal]) { this.fs.material = m; try { await this.r.compileAsync(this.fsS, this.oc); } catch { } }
    this.cometA = { x: 0, y: 0 }; for (const z of [40, 21, 9]) { s.z = z; this.frame(.016); await breath(); } Object.assign(s, keep); this.mood = null;
  }
  finer(by) { const l = clamp(this.level + by, 0, LEVELS.length - 1); if (l === this.level) return false; this.level = l; this.resize(); return true; }
  // frames are taking this many milliseconds: go straight to the finest level that should fit
  ease(ms) { const k = LEVELS[this.level][0]; let l = this.level - 1; const floor = ms > 40 ? 0 : Math.min(l, 3); while (l > floor && ms * (.4 + .6 * (LEVELS[l][0] / k) ** 2) > 15.5) l--; return this.finer(l - this.level); }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, d = Math.min(devicePixelRatio || 1, 2, Math.sqrt((this.lite ? 2.4e6 : 4.7e6) / (w * h))), [far, near] = LEVELS[this.level]; this.W = w; this.H = h; this.asp = w / h;
    const at = k => [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))], wd = Math.min(d, this.lite ? 1.6 : 2) * far;
    const [W, H] = at(d); this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.pw = W; this.ph = H; this.rtA.setSize(...at(wd)); this.rtB.setSize(...at(wd)); this.rtF.setSize(...at(d * near)); this.rtR.setSize(...at(Math.min(wd * .5, .75)));
    // glow and blur are gathered at a size of their own, so they spread equally far on every screen
    const half = Math.min(d, .92) * .5; this.rtM.setSize(...at(half)); for (let i = 0; i < 6; i++) for (const t of [this.bd[i], this.bu[i], ...(i < 4 ? [this.bl[i], this.blu[i]] : [])]) t.setSize(...at(half / 2 ** i)); this.ry.forEach(t => t.setSize(...at(half / 2)));
    // portrait screens get a taller lens and a narrower world
    const k = this.k = clamp((this.asp - .46) / (1.5 - .46)); this.fov = lerp(52, 40, k); this.cam.fov = this.fov; this.cam.aspect = this.asp; this.cam.updateProjectionMatrix();
    this.narrow = lerp(.40, 1, k); this.stageZ = lerp(10.6, 9.3, k); this.envFit = Math.min(1.12, (this.asp * Math.tan(this.fov * Math.PI / 360) * 2 * this.stageZ) * .80 / 3);
    this.isles.forEach(m => { m.position.x = m.userData.x * lerp(.36, 1, k); const s = m.userData.w * lerp(.62, 1, k); m.scale.set(s, s, 1); m.position.y = m.userData.y + lerp(3.2, 0, k); });
    this.hero.scale.set(lerp(.50, 1, k), lerp(.80, 1, k), 1); this.sun.scale.setScalar(lerp(.74, 1, k)); this.sunGlow.scale.setScalar(15 * lerp(.74, 1, k));
    for (const c of this.clouds) { const A = c.geometry.attributes.aA, B = c.userData.base; for (let i = 0; i < A.count; i++) { A.array[i * 4] = B[i * 4] * lerp(.58, 1, k); } A.needsUpdate = true; }
    this.pFinal.uniforms.uRes.value.set(W, H); this.pFinal.uniforms.uTexel.value.set(1 / this.rtA.width, 1 / this.rtA.height); this.pMerge.uniforms.uPx.value.set(.25 / this.rtM.width, .25 / this.rtM.height);
  }
  /* ---------- mood ---------- */
  static palette(m) { const o = {}; for (const c of COLS) o[c] = lin(m[c]).multiplyScalar(m.k?.[c] ?? 1); o.stars = m.stars; o.veil = m.veil; return o; }
  setMood(m, t = 1) { // t 0..1 blends from the stored start
    const p = m.__p ||= Realm.palette(m); if (!this.mood || t >= 1 && !this._from) { for (const c of COLS) this.u[c].value.set(p[c].r, p[c].g, p[c].b); this.s.stars = p.stars; this.s.veil = p.veil; this.mood = m; return; }
    const f = this._from; for (const c of COLS) { const a = f[c]; this.u[c].value.set(lerp(a.x, p[c].r, t), lerp(a.y, p[c].g, t), lerp(a.z, p[c].b, t)); } this.s.stars = lerp(f.stars, p.stars, t); this.s.veil = lerp(f.veil, p.veil, t); if (t >= 1) { this.mood = m; this._from = null; }
  }
  holdMood() { this._from = { stars: this.s.stars, veil: this.s.veil }; for (const c of COLS) this._from[c] = this.u[c].value.clone(); }

  /* ---------- pointer ---------- */
  pointer(px, py) { this.ptr.tx = px / this.W * 2 - 1; this.ptr.ty = 1 - py / this.H * 2; this.ptr.on = 1; this.ptr.px = px; this.ptr.py = py; }
  ray(px, py) { const v = new T.Vector3(px / this.W * 2 - 1, 1 - py / this.H * 2, .5).unproject(this.cam).sub(this.cam.position).normalize(); return v; }
  ripple(px, py, a = 1) { const v = this.ray(px, py), c = this.cam.position; if (v.y > -.012) return; const t = -c.y / v.y; if (t > 70) return; this.dropAt(c.x + v.x * t, c.z + v.z * t, a); }
  dropAt(x, z, a = 1) { this.drops[this.di].set(x, z, a, .001); this.di = (this.di + 1) % 6; }
  overEnvelope(px, py) { const b = this.envelopeRect(); return px > b.x && px < b.x + b.w && py > b.y && py < b.y + b.h; }
  project(v) { const p = v.clone().project(this.cam); return { x: (p.x + 1) / 2 * this.W, y: (1 - p.y) / 2 * this.H, z: p.z }; }
  envelopeRect() { const e = this.env, s = this.envIn.scale.x * e.scale.x, a = this.project(new T.Vector3(-.75 * s, .5 * s, 0).add(e.position)), b = this.project(new T.Vector3(.75 * s, -.5 * s, 0).add(e.position)); return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }; }
  /* ---------- calligraphy targets: px points -> camera space ---------- */
  setSparks(pts, order) { // pts: Float32Array x,y px ; order 0..1 reading order
    const n = pts.length / 2, D = this.rd, u = 2 * Math.tan(this.fov * Math.PI / 360) * D / this.H, A = this.sT.array, R = this.sR.array; if (!n) return;
    for (let i = 0; i < this.sparkN; i++) { const j = i < n ? i : (Math.random() * n) | 0; A[i * 3] = (pts[j * 2] - this.W / 2) * u; A[i * 3 + 1] = (this.H / 2 - pts[j * 2 + 1]) * u; A[i * 3 + 2] = -D + .02; R[i * 4] = clamp(order[j] * .92 + Math.random() * .08); } this.sT.needsUpdate = this.sR.needsUpdate = true;
  }
  rd = 6; // reading distance

  /* ================= frame ================= */
  frame(dt) {
    const s = this.s, u = this.u, t = u.uTime.value += dt, P = this.ptr, r = this.r; if (!P.on) { P.tx = -.35 + Math.sin(t * .31) * .4; P.ty = .45 + Math.sin(t * .23) * .25; } P.x += (P.tx - P.x) * (1 - Math.exp(-dt * 2.4)); P.y += (P.ty - P.y) * (1 - Math.exp(-dt * 2.4));
    u.uWake.value = s.wake; for (const d of this.drops) if (d.z > 0) { d.w += dt * 1.25; if (d.w > 9) d.z = 0; }
    // camera
    const c = this.cam, sw = s.sway; c.position.set(s.x + P.x * .55 * sw + Math.sin(t * .23) * .07 * sw, s.y + P.y * .22 * sw + Math.sin(t * .31) * .05 * sw, s.z);
    const tz = c.position.z - 10; c.up.set(0, 1, 0); c.lookAt(s.x * .3 + P.x * .16 * sw, lerp(s.y, s.ty, 1) + P.y * .05 * sw, tz); if (s.pitch) c.rotateX(s.pitch); if (s.yaw) c.rotateY(s.yaw); c.updateMatrixWorld(); u.uCam.value.copy(c.position);
    // sky moves with the visitor
    this.sky.position.copy(c.position); this.sky.material.uniforms.uStars.value = s.stars; this.sky.material.uniforms.uVeil.value = s.veil; this.sea.position.set(c.position.x, 0, c.position.z);
    const sd = new T.Vector3(0, 4.05, -160).sub(new T.Vector3(0, 2.3, 9)).normalize(); u.uSunDir.value.copy(sd);
    // the visitor's lamp: a warm light carried by the pointer
    const V = this.ray((P.x + 1) / 2 * this.W, (1 - P.y) / 2 * this.H), ld = s.fly > .5 ? 4.6 : 5.6; u.uLamp.value.copy(c.position).addScaledVector(V, ld).add(new T.Vector3(-.5, .9, 0)); const li = .92 + .06 * Math.sin(t * 2.3); u.uLampCol.value.set(1 * li, .80 * li, .53 * li);
    u.uPtr.value.set(c.position.x + V.x * 7, c.position.y + V.y * 7, c.position.z + V.z * 7, P.on * .9);
    // shamsa
    const q = [.010, -.016, .022, -.030]; this.rings.forEach((m, i) => { m.rotation.z = t * q[i] + s.sunSpin * [1, -1.3, 1.6, -2][i] || t * q[i]; const M = m.material.uniforms; M.uLit.value = s.sunLit * [1.3, 1, .9, .8][i]; M.uAlpha.value = s.sun * [.30, .42, .62, .9][i]; M.uDraw.value = s.sunDraw; }); this.sun.rotation.set(P.y * .05 * sw, P.x * .10 * sw, 0);
    this.sunGlow.material.uniforms.uI.value = (.06 + s.sunLit * .34 + u.uVoice.value * .5) * s.wake * s.sun;
    this.isles.forEach(m => { m.position.y += (Math.sin(t * .22 + m.userData.ph) * .16 - (m.userData.b || 0)); m.userData.b = Math.sin(t * .22 + m.userData.ph) * .16; });
    // gate
    const inG = c.position.z > 20; this.gate.visible = c.position.z > 30; this.arch2.visible = c.position.z > 19; this.hero.visible = c.position.z > 11.5; this.doors.forEach((d, i) => { d.visible = c.position.z > 29; d.rotation.y = (i ? 1 : -1) * -s.door * 1.72; d.children[0].material.uniforms.uGlowD.value = s.doorGlow; });
    this.gateGlow.visible = c.position.z > 33.5; this.gateGlow.material.uniforms.uI.value = s.doorGlow * .30 * (1 + s.door * .9);
    // envelope
    const e = this.env, bob = Math.sin(t * .9) * .055 + Math.sin(t * .53) * .03, ef = this.envFit; e.position.set(s.envX, 2.86 + bob + s.envY, s.envZ); e.scale.setScalar(s.envS * ef); e.rotation.set(-P.y * .13 * sw + s.envRX + Math.sin(t * .7) * .018, P.x * .24 * sw + s.envRY + Math.sin(t * .47) * .03, Math.sin(t * .6) * .012); e.visible = s.envFade > .01;
    const E = this.eu; E.uFade.value = s.envFade; E.uOpen.value = s.open; E.uSheen.value = s.sheen; const th = s.flap * Math.PI * 1.06, kk = s.curl; E.uTh.value = th; E.uK.value = kk; this.flap.renderOrder = s.flap > .5 ? 39 : 46; this.flap.position.z = -.030 * smooth(.30, .62, s.flap); if (this.sparkOnNow = s.sparkOn > 0) { const f = this.sparkMat.uniforms.uFrom.value, k = smooth(0, .9, s.rise), q = c.matrixWorld.elements; if (s.rise > 0) { const tx = lerp(e.position.x, q[12] - q[8] * (this.rd + .3), s.fly), ty = lerp(e.position.y - .3 + k * 1.6, q[13] - q[9] * (this.rd + .3), s.fly), tz2 = lerp(e.position.z + .4, q[14] - q[10] * (this.rd - .2), s.fly), a = 1 - Math.exp(-dt * 6); f.x += (tx - f.x) * a; f.y += (ty - f.y) * a; f.z += (tz2 - f.z) * a; } }
    { const L = .60, A = th + kk * L, y = Math.abs(kk) < 1e-3 ? -Math.cos(th) * L : -(Math.sin(A) - Math.sin(th)) / kk, z = Math.abs(kk) < 1e-3 ? Math.sin(th) * L : -(Math.cos(A) - Math.cos(th)) / kk; this.seal.position.set(0, .5 + y, z + .016 + .012 * Math.cos(A)); this.seal.rotation.x = -A; this.seal.visible = s.burn < .99 && s.envFade > .01; }
    const M = this.sealMat.uniforms; M.uBurn.value = s.burn; M.uFade.value = s.envFade; M.uHot.value = s.hot * (1 + .25 * Math.sin(t * 9)); const up = smooth(-2.6, -.2, s.envY); this.innerGlow.uniforms.uI.value = s.open * .7 * s.envFade * up; this.iglow.visible = s.open > .01; this.backGlowM.uniforms.uI.value = s.glow * s.envFade * up * (.42 + .10 * Math.sin(t * 1.1));
    this.poseLetter(); this.poseChart();
    // sparks
    this.spark.visible = s.sparkOn > 0; if (this.spark.visible) { const Q = this.sparkMat.uniforms; Q.uP.value = s.sparkP; Q.uOut.value = s.sparkOut; Q.uBurst.value = s.burst; Q.uCamM.value.copy(c.matrixWorld); }
    this.comet.visible = s.comet >= 0; if (this.comet.visible) { const k = s.comet, a = this.cometA, b = e.position; const D = 8.5, U = 2 * Math.tan(this.fov * Math.PI / 360) * D / this.H; const w = new T.Vector3((a.x - this.W / 2) * U, (this.H / 2 - a.y) * U, -D).applyMatrix4(c.matrixWorld); const kk = k * k * (3 - 2 * k); w.lerp(b, Math.pow(kk, 1.4)); w.y += Math.sin(k * Math.PI) * .5; this.comet.position.copy(w); this.comet.scale.setScalar(.55 + .5 * Math.sin(k * Math.PI)); this.comet.quaternion.copy(c.quaternion); this.cometM.uniforms.uI.value = 3.4 * smooth(0, .1, k); }
    this.seaMat.uniforms.uGlow.value = s.sea * s.envFade;
    this.petals.visible = s.wake > .4 && s.pitch < .2; this.render(t);
  }
  poseLetter() {
    const s = this.s, L = this.letter, g = this.pg, show = s.page > .001; L.visible = show; if (!show) return; const c = this.cam, D = this.rd, U = 2 * Math.tan(this.fov * Math.PI / 360) * D / this.H;
    // page boxes in px. closed: one leaf lying on the other
    const sp = g.stack, wN = sp ? g.w : g.w / 2, hN = sp ? g.h * g.split : g.h, wP = sp ? g.w : g.w / 2, hP = sp ? g.h - hN : g.h; const cx = g.x + g.w / 2, cy = g.y + g.h / 2;
    // reading pose in world
    const read = new T.Matrix4().makeTranslation(0, 0, -D).premultiply(c.matrixWorld).multiply(new T.Matrix4().makeScale(U, U, U));
    // resting pose inside the envelope
    const es = this.envIn.scale.x * this.env.scale.x, fit = Math.min(.90 * es / hN, 1.36 * es / wN), up = s.rise * .86 * es; const rest = new T.Matrix4().makeTranslation(0, up - .02 * es, .004).premultiply(new T.Matrix4().compose(this.env.position, this.env.quaternion, new T.Vector3(1, 1, 1))).multiply(new T.Matrix4().makeScale(fit, fit, fit));
    const a = dec(rest), b = dec(read), k = s.fly, kk = k; const p = a.p.lerp(b.p, kk), q = a.q.slerp(b.q, kk), sc = a.s.lerp(b.s, kk); const spin = Math.sin(k * Math.PI); q.multiply(new T.Quaternion().setFromEuler(new T.Euler(spin * -.22, spin * .34 + s.spin * Math.PI * 2, spin * .04))); p.y += spin * .30; { const e = c.matrixWorld.elements, back = Math.sin(s.turn * Math.PI) * -1.4 - Math.sin(s.spin * Math.PI) * .9; p.x += e[8] * back; p.y += e[9] * back; p.z += e[10] * back; } L.matrix.compose(p, q, sc); L.matrixWorldNeedsUpdate = true;
    // centre shifts from the lone leaf to the whole spread as it opens
    const o = s.turn, oe = o, ox = cx - this.W / 2, oy = this.H / 2 - cy; const T1 = (x, y, z = 0) => new T.Matrix4().makeTranslation(x, y, z);
    const N = this.night, Pp = this.pearl; let mN, mP;
    if (!sp) { const shift = lerp(-g.w / 4, 0, oe), hinge = T1(ox * kk + shift, oy * kk); mN = hinge.clone().multiply(T1(wN / 2, 0)).multiply(new T.Matrix4().makeScale(wN, hN, 1)); mP = hinge.clone().multiply(new T.Matrix4().makeRotationY((1 - oe) * Math.PI * .998)).multiply(T1(-wP / 2, 0, 0)).multiply(new T.Matrix4().makeScale(wP, hP, 1)); }
    else { const y0 = g.h / 2 - hN, shift = lerp(-y0 - hN / 2, 0, oe), hinge = T1(ox * kk, oy * kk + y0 + shift); mN = hinge.clone().multiply(T1(0, hN / 2)).multiply(new T.Matrix4().makeScale(wN, hN, 1)); mP = hinge.clone().multiply(new T.Matrix4().makeRotationX((1 - oe) * Math.PI * -.998)).multiply(T1(0, -hP / 2, 0)).multiply(new T.Matrix4().makeScale(wP, hP, 1)); }
    N.matrix.copy(mN); Pp.matrix.copy(mP); N.matrixWorldNeedsUpdate = Pp.matrixWorldNeedsUpdate = true; Pp.renderOrder = 43; Pp.visible = true;
    for (const [m, w, h, sgn] of [[N, wN, hN, sp ? 0 : 1], [Pp, wP, hP, sp ? 0 : -1]]) { const M = m.material.uniforms; M.uSize.value.set(w, h); M.uTile.value = g.tile; if (m === N) M.uCrownOn.value = g.crown ?? 1; M.uFade.value = Math.min(1, s.page * 4); M.uLight.value = s.pageLight; M.uSpine.value = o > .02 ? sgn : 0; M.uCurl.value = (m === Pp ? Math.sin(o * Math.PI) * 26 : 0) + (1 - kk) * 0; M.uPtrPx.value.set((this.ptr.x + 1) / 2 * this.W - (sgn < 0 ? g.x : sgn > 0 ? g.x + wP : g.x), (1 - this.ptr.y) / 2 * this.H - (sp && m === Pp ? g.y + hN : g.y)); }
  }
  poseChart() { const s = this.s, C = this.chart; C.visible = s.chartI > .002; if (!C.visible) return; const D = 6, U = 2 * Math.tan(this.fov * Math.PI / 360) * D / this.H, p = this.cp; C.matrix.copy(this.cam.matrixWorld).multiply(new T.Matrix4().makeTranslation((p.x - this.W / 2) * U, (this.H / 2 - p.y) * U, -D)).multiply(new T.Matrix4().makeRotationZ((1 - s.chart) * -.5)).multiply(new T.Matrix4().makeScale(p.r * U, p.r * U, 1)); C.matrixWorldNeedsUpdate = true; this.cu.uDraw.value = s.chart; this.cu.uI.value = s.chartI; this.cu.uSel.value = s.sel; }

  pass(m, to) { this.fs.material = m; this.r.setRenderTarget(to); this.r.render(this.fsS, this.oc); }
  render(t) {
    const r = this.r, c = this.cam, s = this.s, u = this.u, dot = t => { u.uPx.value = t.height / (2 * Math.tan(this.fov * Math.PI / 360)); };
    // only the arches have edges that need smoothing. Past the last of them the sea and sky go without, and are drawn finer instead
    const W = this.rtW = c.position.z > 11.5 ? this.rtA : this.rtB; 
    // reflection: the same world seen from beneath the glass
    const m = this.mcam; m.projectionMatrix.copy(c.projectionMatrix); m.projectionMatrixInverse.copy(c.projectionMatrixInverse); const F = new T.Matrix4().makeScale(1, -1, 1); m.matrixWorld.copy(F).multiply(c.matrixWorld).multiply(F); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.matrixWorldAutoUpdate = false;
    this.uRM.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const rest = s.focus > .995 && s.flash < .01 && !this.moving && (this.fc = ((this.fc || 0) + 1) % 4) !== 0; if (!rest) {
    this.sea.visible = false; u.uClip.value = .0; const dv = this.dust.visible, pv = this.petals.visible; this.dust.visible = this.petals.visible = false; r.setClearColor(0x000000, 0); r.setRenderTarget(this.rtR); r.clear(); r.render(this.world, m); 
    { const l = this.letter.visible, sp = this.spark.visible, ch = this.chart.visible; this.letter.visible = this.spark.visible = this.chart.visible = false; if (s.envFade > .01) r.render(this.front, m); this.letter.visible = l; this.spark.visible = sp; this.chart.visible = ch; }
    this.sea.visible = true; u.uClip.value = -99; this.dust.visible = dv; this.petals.visible = pv; this.seaMat.uniforms.tRef.value = this.rtR.texture;
    dot(W); r.setRenderTarget(W); r.clear(); r.render(this.world, c); }
    const near = this.env.visible || this.letter.visible || this.spark.visible || this.chart.visible || this.comet.visible, none = this.none ||= new T.DataTexture(new Uint8Array(4), 1, 1); if (!none.version) none.needsUpdate = true;
    if (near) { dot(this.rtF); r.setRenderTarget(this.rtF); r.clear(); r.render(this.front, c); } const front = near ? this.rtF.texture : none;
    // gather light
    const D = this.pDown.uniforms, Up = this.pUp.uniforms, M = this.pMerge.uniforms; M.tW.value = this.rtW.texture; M.tF.value = front; this.pass(this.pMerge, this.rtM);
    let src = this.rtM; for (let i = 0; i < 6; i++) { D.tA.value = src.texture; D.uPx.value.set(1 / src.width, 1 / src.height); D.uKnee.value = i === 0 ? .95 : 0; this.pass(this.pDown, this.bd[i]); src = this.bd[i]; }
    src = this.bd[5]; for (let i = 4; i >= 0; i--) { Up.tA.value = src.texture; Up.tB.value = this.bd[i].texture; Up.uPx.value.set(1 / src.width, 1 / src.height); Up.uMix.value = 1.05; this.pass(this.pUp, this.bu[i]); src = this.bu[i]; }
    const R = this.pRay.uniforms, sp = this.project(c.position.clone().addScaledVector(new T.Vector3(0, 4.05, -16).sub(c.position), 1)); R.uC.value.set(sp.x / this.W, 1 - sp.y / this.H); R.uAsp.value = this.asp; const face = clamp(1 - Math.abs(s.pitch) * 1.4);
    R.tA.value = this.bd[1].texture; R.uLen.value = .30; R.uFirst.value = 1; this.pass(this.pRay, this.ry[0]); R.tA.value = this.ry[0].texture; R.uLen.value = .62; R.uFirst.value = 0; this.pass(this.pRay, this.ry[1]);
    const Q = this.pFinal.uniforms; if (s.focus > .003) { src = this.rtW; for (let i = 0; i < 4; i++) { D.tA.value = src.texture; D.uPx.value.set(1 / src.width, 1 / src.height); D.uKnee.value = 0; this.pass(this.pDown, this.bl[i]); src = this.bl[i]; } for (let i = 2; i >= 0; i--) { Up.tA.value = src.texture; Up.tB.value = this.bl[3].texture; Up.uPx.value.set(1 / src.width, 1 / src.height); Up.uMix.value = 1; Up.tB.value = none; this.pass(this.pUp, this.blu[i]); src = this.blu[i]; } }
    Q.tW.value = this.rtW.texture; Q.tF.value = front; Q.tBloom.value = this.bu[0].texture; Q.tRays.value = this.ry[1].texture; Q.tBlur.value = this.blu[0].texture; Q.uFocus.value = s.focus; Q.uBloom.value = s.bloom; Q.uRay.value = s.ray * face; Q.uTime.value = t; Q.uFlash.value = s.flash; Q.uExp.value = s.exp; Q.uVig.value = s.vig; this.pass(this.pFinal, null);
  }
}

/* helpers */
const breath = () => new Promise(f => document.hidden ? setTimeout(f) : requestAnimationFrame(() => setTimeout(f))); // lets the loading screen draw between two pieces of work
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function inst(g, P, n) { const q = new T.InstancedBufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); if (g.index) q.setIndex(g.index); q.instanceCount = n; q.setAttribute('aP', new T.InstancedBufferAttribute(P, 4)); return q; }
function sphere(r) { const p = []; for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; p.push(new T.Vector2(Math.max(1e-4, Math.sin(a) * r), -Math.cos(a) * r)); } return new T.LatheGeometry(p, 32); }
function dec(m) { const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); m.decompose(p, q, s); return { p, q, s }; }
function widthAt(P, y) { for (let i = 1; i < P.length; i++) if (y <= P[i][1]) { const a = P[i - 1], b = P[i], k = (y - a[1]) / (b[1] - a[1] || 1); return a[0] + (b[0] - a[0]) * k; } return 0; }
const FLAP = [[0.75,0.0],[0.7499,0.0075],[0.7495,0.015],[0.7487,0.0224],[0.7474,0.0298],[0.7456,0.0371],[0.7431,0.0444],[0.7399,0.0515],[0.7359,0.0585],[0.731,0.0654],[0.7251,0.0721],[0.7181,0.0786],[0.71,0.085],[0.6973,0.0941],[0.6842,0.1037],[0.6709,0.1138],[0.6572,0.1243],[0.6434,0.1351],[0.6294,0.1463],[0.6153,0.1576],[0.6011,0.1691],[0.587,0.1806],[0.5728,0.1922],[0.5588,0.2037],[0.545,0.215],[0.5343,0.2235],[0.5248,0.2316],[0.5161,0.2393],[0.5081,0.2465],[0.5008,0.2532],[0.4938,0.2594],[0.487,0.265],[0.4802,0.2702],[0.4733,0.2748],[0.4661,0.2788],[0.4584,0.2822],[0.45,0.285],[0.4379,0.2894],[0.4265,0.2949],[0.4157,0.3016],[0.4054,0.3093],[0.3954,0.3179],[0.3856,0.3275],[0.376,0.3379],[0.3663,0.3491],[0.3565,0.3609],[0.3464,0.3734],[0.336,0.3865],[0.325,0.4],[0.3137,0.4119],[0.3025,0.4227],[0.2913,0.4325],[0.28,0.4415],[0.2688,0.4498],[0.2575,0.4575],[0.2463,0.4648],[0.235,0.4719],[0.2238,0.4788],[0.2125,0.4856],[0.2013,0.4927],[0.19,0.5],[0.1777,0.5091],[0.1655,0.5188],[0.1533,0.5291],[0.1407,0.5402],[0.1276,0.5519],[0.1138,0.5644],[0.0988,0.5776],[0.0826,0.5915],[0.0648,0.6062],[0.0453,0.6216],[0.0238,0.6379],[0.0,0.655],[0.0,0.655]];
