import { SKIES, MORE, THRESHOLD } from './skies.js';
import { Sound } from './audio.js';
import { dress, screen, linesOf, resync } from './lines.js';
import { Title } from './title.js';
const gsap = window.gsap, $ = i => document.getElementById(i), body = document.body, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const touch = matchMedia('(pointer:coarse)').matches;
const lite = touch || Math.min(screen.width, screen.height) < 700 || (navigator.hardwareConcurrency || 8) < 4;
const sound = new Sound(); let R = null, S = null, AY = [], today = null, ready = null, cur = null, sky = 0, sel = -1, tl = null;
const view = v => { body.dataset.view = v; $('letter').hidden = v !== 'letter' && v !== 'busy-letter'; $('skies').hidden = v !== 'skies'; screen(v); };
// what the visitor saved. It stays on the device until there is a database
const shelf = key => ({ get() { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } }, set(v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { } } });
const store = shelf('letters-saved');
const themeOf = a => Math.max(0, SKIES.findIndex(s => s.id === a.theme)), skyOf = a => [...SKIES, ...MORE].find(s => s.id === a?.theme) || SKIES[0];
// 2:155–157 for ayat that follow one another, 2:115, 117 for ayat that do not
const refOf = a => `${a.s}:` + a.verses.map(v => v.n).reduce((l, n) => { const r = l.at(-1); if (r && n === r[1] + 1) r[1] = n; else l.push([n, n]); return l; }, []).map(([f, t]) => t > f ? `${f}–${t}` : f).join(', ');
const arNum = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);

/* ---------- arrival ---------- */
const IMG = ['shamsaA', 'shamsaB', 'shamsaC', 'shamsaD', 'body', 'flap', 'liner', 'seal', 'door', 'corner', 'edge', 'crown', 'lace', 'clouds', 'isl0', 'isl1', 'isl2'];
async function boot() {
  // the graphics chip takes a while to wake, so it is asked first and the scene is built on it once everything has arrived
  const gl = $('realm').getContext('webgl2', { alpha: true, depth: false, stencil: false, antialias: false, powerPreference: 'high-performance' });
  view('boot'); const title = new Title($('title')); let done = 0; const total = IMG.length + 4, tick = () => title.to(++done / total);
  const img = {}; const one = n => new Promise((ok, no) => { const i = new Image(); i.onload = () => { img[n] = i; tick(); ok(); }; i.onerror = no; i.src = `img/${n}.webp`; });
  const data = fetch('data/ayat.json').then(r => r.json()).then(d => { AY = d.sort((a, b) => a.day < b.day ? -1 : 1); tick(); });
  const fonts = Promise.all([document.fonts.load('40px Hafs', 'ٱللَّهُ'), document.fonts.load('40px SurahNames', '001'), document.fonts.load('18px Albert'), document.fonts.load('18px Albert', 'ā'), document.fonts.load('500 16px Messiri'), document.fonts.load('600 18px Messiri')]).then(tick, tick);
  try { await data; } catch { $('title').querySelector('.note').textContent = 'The letters could not be reached. Please reload.'; return; }
  newDay();
  try { if (!gl) throw 0; const [{ Realm }] = await Promise.all([import('./realm.js'), ...IMG.map(one), fonts]); R = new Realm($('realm'), img, { lite }); S = R.s; await R.warm(); tick(); }
  catch (e) { console.warn('Showing the plain letters:', e?.message || e); body.classList.add('flat'); R = null; S = {}; }
  if (R) { R.setMood(THRESHOLD); S.sunDraw = 0; S.envFade = 0; S.sunLit = .2; }
  keptCount(); buildThemes(); dress(); await title.done(); if (R) loop(); body.classList.add('lit'); view('gate'); window.site = { get R() { return R; }, get S() { return S; }, AY, open, present, enter, leave, skies: toSkies, close, choose, setSky, get tl() { return tl; } };
}
// Every letter in ayat.json has its own day, and the visitor's own calendar decides which one is today's. A day without a letter says so.
let dayKey = ''; const keyOf = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'), dateOf = k => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(k + 'T12:00'));
function newDay() {
  const k = keyOf(new Date()); if (k === dayKey || !AY.length) return; dayKey = k; const was = today;
  today = AY.find(a => a.day === k) || null;
  if (!ready || ready === was) ready = today; stageUi();
}
const passed = () => AY.filter(a => a.day < dayKey), mayOpen = a => a === today || a.day < dayKey;
const label = (b, t) => { [...b.childNodes].find(n => n.nodeType === 3).data = t; };
// the words around the envelope belong to the letter that is in it
function stageUi() {
  const old = ready && ready !== today; $('d1').textContent = dateOf(old ? ready.day : dayKey); $('to-today').hidden = !old; $('open').hidden = $('env-hit').hidden = !ready; $('wait').hidden = !!ready;
  if (!ready) { const next = AY.find(a => a.day > dayKey); $('wait').textContent = next ? `There is no letter for today.\nThe ${next === AY[0] ? 'first' : 'next'} one opens on ${dateOf(next.day).replaceAll(' ', '\u00a0')}.` : 'There is no letter for today yet.'; }
  const t = old ? 'Open this ayah' : 'Open the ayah of the day'; label($('open'), t); $('env-hit').setAttribute('aria-label', t);
}

/* ---------- the clock ---------- */
gsap.ticker.lagSmoothing(90, 45); // a late frame slows the scene for an instant, it never makes it jump
let last = 0, lastRect = '';
function loop() {
  gsap.ticker.add(() => { const n = performance.now(), raw = n - last, dt = Math.min(.034, raw / 1000 || .016); last = n; if (document.hidden) return;
    R.u.uVoice.value = sound.tick(dt); R.moving = !!tl?.isActive(); R.frame(window.siteStep ?? dt); place(); if (sound.el && sound.reciting) linesOf($('listen')).hold(clamp(sound.el.currentTime / (sound.el.duration || 1)));
    if (!window.siteFixed) pace(raw); });
}
// hold a steady frame rate by drawing the scenery a little finer or coarser. Going up waits for a quiet moment, so nothing shifts mid-flight
let sum = 0, count = 0, quiet = 0, late = 0, patience = 4, before = null, from = 0; // from: a graphics chip needs a moment to wake, so the first seconds do not count
function pace(raw) {
  from ||= last + 3500; if (raw > 400 || last < from) { sum = count = 0; return; } if (++count < 1) return; sum += raw; if (count < 45 && sum < 900) return; const ms = sum / count, moving = tl?.isActive(); sum = 0; count = -3;
  if (ms > (moving ? 22 : 19)) {
    quiet = 0; if (++late < 2 && ms < 45) return; late = 0; if (before && ms > before.ms * .93) { if (R.level <= before.level - 2) { R.finer(before.level - R.level); before = null; from = last + 3e4; return; } } else before = { ms, level: R.level }; // drawing less did not help, so the device itself is holding the pace: give the detail back
    patience = Math.min(60, patience * 2.5); if (!R.ease(ms)) gsap.ticker.lagSmoothing(250, 80);
  } else { before = null; late = 0; if (!moving && ++quiet > patience) { R.finer(1); quiet = 0; } }
}
function place() { if (body.dataset.view !== 'stage') return; const b = R.envelopeRect(), k = `translate(${Math.round(b.x)}px,${Math.round(b.y)}px)`; if (k !== lastRect) { const h = $('env-hit').style; h.transform = lastRect = k; h.width = Math.round(b.w) + 'px'; h.height = Math.round(b.h) + 'px'; } }
const PACE = 1.3; // the speed of every journey: 1 is slow and dreamy, higher is quicker
const T = () => { tl?.kill(); return tl = gsap.timeline().timeScale(PACE); };
const mood = (m, d, at) => { if (!R) return; const k = { t: 0 }; tl.add(() => R.holdMood(), at); tl.to(k, { t: 1, duration: d, ease: 'sine.inOut', onUpdate: () => R._from && R.setMood(m, k.t), onComplete: () => R.setMood(m, 1) }, at + .01); };

// The way in, as [what moves, from, to, starts, lasts]: the light swells, the doors part, and the camera never stops until it arrives.
// Every step eases the same way at both ends, so played from its last moment to its first it is also the way out.
const LONG = 18.1, way = () => [['doorGlow', 1, 1.8, 0, 4.4], ['bloom', .15, .18, 0, 4.4], ['ray', .55, .8, 0, 4.4],
  ['door', 0, 1, .9, 8.4], ['wake', .3, 1, 1.2, 8], ['z', 48.5, R.stageZ, 1.6, 16.5], ['y', 2.35, 1.9, 2.4, 7.5], ['y', 1.9, 2.35, 9.9, 8], ['ty', 3.35, 2.95, 5, 11],
  ['flash', 0, .1, 4.4, 3.4], ['doorGlow', 1.8, .22, 4.4, 3.2], ['flash', .1, 0, 7.8, 4.6], ['sunDraw', 0, 1, 8, 9], ['sunLit', .2, .34, 10, 6], ['bloom', .18, .13, 9.5, 6], ['ray', .8, .46, 9.5, 6],
  ['envY', -4.4, 0, 10.6, 6.6], ['envRY', -.34, 0, 10.6, 7.4]]; // the envelope rises out of the water
let muted = false;
function enter() {
  if (body.dataset.view !== 'gate') return; if (!muted) { sound.start(); sound.ambient(true, 4); } soundUi(); newDay();
  view('passing'); const wanted = AY.find(a => '#' + a.id === location.hash && mayOpen(a)); ready = wanted || today; stageUi(); if (!R) return wanted ? open(wanted) : view('stage');
  sound.gate(); T(); tl.set(S, { envFade: 1, envY: -4.4, envRY: -.34 }, 10.6); for (const [k, , to, at, d] of way()) tl.to(S, { [k]: to, duration: d, ease: 'sine.inOut' }, at);
  tl.add(() => R.dropAt(0, .1, 1.5), 11.8).add(() => R.dropAt(0, .2, 1), 14).add(() => wanted ? open(wanted) : view('stage'), 16.6).fromTo(S, { sheen: -1.2 }, { sheen: 1.4, duration: 4.2, ease: 'sine.inOut' }, 16.4);
  mood(skyOf(ready), 10, 3.6);
}
// back out: the envelope sinks, the camera draws away over the water, and the doors close behind it
function leave() {
  if (body.dataset.view !== 'stage') return; if (!R) return view('gate'); view('passing'); sound.sweep(); T(); for (const [k, from, , at, d] of way()) tl.to(S, { [k]: from, duration: d, ease: 'sine.inOut' }, LONG - at - d);
  tl.add(() => R.dropAt(0, .2, 1), 3.6).add(() => R.dropAt(0, .1, 1.5), 6).set(S, { envFade: 0, envY: 0, envRY: 0 }, LONG - 10.6).add(() => sound.gate(), 11.4).add(() => { if (sound.on) sound.ambient(false, 3.4); }, 14.6)
    .add(() => { view('gate'); $('enter').focus({ preventScroll: true }); }, LONG - 1.4);
  mood(THRESHOLD, 10, LONG - 13.6);
}
// another day's letter, or a day without one: this envelope goes back into the water, the sky changes, and the next one rises
function present(a) {
  if (body.dataset.view !== 'stage') return; if (a === ready) { if (R) gsap.fromTo(S, { sheen: -1.2 }, { sheen: 1.4, duration: 3, ease: 'sine.inOut' }); return; } ready = a; if (!R) return stageUi();
  view('passing'); sound.sweep(); T(); tl.to(S, { envY: -4.4, envRY: .26, duration: 3.2, ease: 'sine.inOut' }, 0).add(() => R.dropAt(0, .1, 1.4), 1.5).add(stageUi, 2.4).set(S, { envRY: -.34 }, 3.3).add(() => R.dropAt(0, .1, 1.5), 4.1)
    .to(S, { envY: 0, duration: 4.2, ease: 'sine.inOut' }, 3.4).to(S, { envRY: 0, duration: 4.6, ease: 'sine.inOut' }, 3.4).fromTo(S, { sheen: -1.2 }, { sheen: 1.4, duration: 3.6, ease: 'sine.inOut' }, 6.4).add(() => view('stage'), 6.6);
  mood(skyOf(a), 5.8, .4);
}
// now and then a band of light crosses the envelope
setInterval(() => { if (R && body.dataset.view === 'stage' && !document.hidden) { gsap.fromTo(S, { sheen: -1.2 }, { sheen: 1.4, duration: 4.6, ease: 'sine.inOut' }); R.dropAt((Math.random() - .5) * 3, Math.random() * 2, .6); } }, 12000);

/* ---------- letters ---------- */
// what stands under a heading: paragraphs, numbered when the letter holds several ayat. A heading with nothing to say is not shown
function part(id, list, many) { const box = $(id); box.closest('section').hidden = !list; box.replaceChildren(...(list || []).map(v => { const p = document.createElement('p'); if (many && v.n) { const s = document.createElement('sup'); s.textContent = v.n; p.append(s); } p.append(v.t ?? v); return p; })); }
const byline = a => `Translation ${/^based/.test(a.by) ? '' : 'by '}${a.by}`;
function fill(a) {
  cur = a; $('surah').textContent = String(a.s).padStart(3, '0'); $('surah').setAttribute('aria-label', 'Surah ' + a.surah);
  const p = $('ayah'); p.textContent = ''; a.verses.forEach(v => { for (const w of v.ar.split(/\s+/)) { if (!w) continue; const s = document.createElement('span'); s.textContent = w; p.append(s, ' '); } const e = document.createElement('span'); e.textContent = arNum(v.n); e.className = 'end'; p.append(e, ' '); });
  $('ref').textContent = `${a.surah} ${refOf(a)}`; const many = a.verses.length > 1; const tr = $('tr'); tr.textContent = ''; for (const v of a.verses) { if (many) { const s = document.createElement('sup'); s.textContent = v.n; tr.append(s); } tr.append(v.en + ' '); }
  $('scroll').classList.toggle('brief', !a.tafsir && !a.mine); part('taf', a.tafsir, many); part('mine', a.mine); $('src').textContent = `${byline(a)}.${a.tafsirBy === 'mukhtasar' ? ' Tafseer from Al-Mukhtasar in Interpreting the Noble Quran by the Tafsir Center for Quranic Studies, QuranEnc.com, version of 23 June 2025.' : ''} Recitation by Mishary Rashid Alafasy.`;
  $('ibn').href = `https://quran.com/${a.s}:${a.verses[0].n}/tafsirs/en-tafisr-ibn-kathir`; $('scroll').scrollTop = 0; $('ayah-box').scrollTop = 0; sound.load(`audio/${a.id}.mp3`); listenUi(false); keepUi();
}
function layout() { // one rectangle in px, shared by the 3D pages and the text above them
  const W = innerWidth, H = innerHeight, stack = W / H < 1.05 || (W < 860 && H > 560), len = cur ? cur.verses.reduce((n, v) => n + v.ar.length, 0) : 100, low = H < 480, foot = W < 620 ? 88 : low ? 56 : 92; const g = { stack };
  if (stack) { g.w = Math.min(W - 16, 640); g.h = Math.min(H - foot - 8, 1100); g.y = Math.max(8, (H - foot - g.h) / 2); g.split = clamp(.36 + len / 2400, .38, .56); g.tile = Math.min(112, g.w * (len > 300 ? .22 : .27)); }
  else { g.h = Math.min(H - foot - (low ? 6 : 26), 820); g.w = Math.min(W - (low ? 24 : 56), 1340, g.h * (low ? 2.5 : 1.86)); g.y = Math.max(low ? 6 : 20, (H - foot + 6 - g.h) / 2); g.split = .5; g.tile = clamp(g.h * .22, 90, 168); }
  g.x = (W - g.w) / 2; const band = g.tile * 150 / 768, L = $('letter').style, px = v => v + 'px', wn = stack ? g.w : g.w / 2, pad = stack ? 8 : clamp(wn * .045, 14, 34), air = stack ? clamp(wn * .065, 22, 40) : clamp(wn * .105, 26, 72);
  $('night').style.setProperty('--pad', `${px(band + (stack ? 4 : 8))} ${px(band + pad)} ${px(band + (stack ? 4 : 10))}`); $('pearl').style.setProperty('--pad', `${px(stack ? 10 : low ? 6 : air * .62)} ${px(air - 10)} ${px(stack ? 6 : 10)} ${px(air)}`);
  g.crown = stack ? clamp(1 - len / 700, .42, .9) : low ? .5 : clamp((H < 680 ? 1 : 1.12) - len / (H < 680 ? 640 : 1500), H < 680 ? .34 : .62, 1); const cw = Math.min(wn * .56, g.tile * 1.75) * g.crown;
  L.setProperty('--crown', px(cw * .5 - (stack ? 6 : 2))); L.setProperty('--sz', px(clamp(wn * .098, low ? 26 : 34, 60) * (len > (stack ? 300 : 600) ? .8 : 1))); const en = cur ? cur.verses.reduce((n, v) => n + v.en.length, 0) : 200; L.setProperty('--tr', px(clamp(wn * (en > 420 ? .036 : .042), 20, 27)));
  const place = () => { const hn = stack ? g.h * g.split : g.h; Object.assign($('night').style, { left: px(stack ? g.x : g.x + wn), top: px(g.y), width: px(wn), height: px(hn) }); Object.assign($('pearl').style, { left: px(g.x), top: px(stack ? g.y + hn : g.y), width: px(wn), height: px(stack ? g.h - hn : g.h) }); return fit(); };
  const want = W < 620 ? 27 : 32; let f = place(); while (stack && f < want && g.split < .67) { g.split += .03; f = place(); } // a long ayah earns a taller page
  if (R) R.pg = g; return g;
}
function fit() { const b = $('ayah-box'), p = $('ayah'), h = b.clientHeight - 8; let lo = 21, hi = Math.min(84, b.clientWidth * .17); const set = m => { p.style.fontSize = m + 'px'; p.style.lineHeight = m > 50 ? 1.8 : m < 28 ? 1.84 : 1.92; return p.offsetHeight <= h && p.scrollWidth <= b.clientWidth + 1; }; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (set(m)) lo = m; else hi = m; } lo = Math.floor(lo * 2) / 2; const ok = set(lo); b.classList.toggle('more', !ok); return ok ? lo : 0; }
function aim() { // sample the written ayah so the sparks know where to land
  const box = $('ayah-box').getBoundingClientRect(), k = 1.25, c = document.createElement('canvas'); c.width = Math.ceil(box.width * k); c.height = Math.ceil(box.height * k); const x = c.getContext('2d', { willReadFrequently: true }); x.scale(k, k); const cs = getComputedStyle($('ayah')); x.font = `${cs.fontSize} Hafs`; x.direction = 'rtl'; x.textAlign = 'right'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; const asc = x.measureText('ل').fontBoundingBoxAscent;
  const w = [...$('ayah').children], id = []; w.forEach(s => { const r = s.getBoundingClientRect(); x.fillText(s.textContent, r.right - box.left, r.top - box.top + asc); id.push(r); });
  const D = x.getImageData(0, 0, c.width, c.height).data, P = []; for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) if (D[(j * c.width + i) * 4 + 3] > 130) P.push(i, j); const n = Math.min(R.sparkN, P.length / 2), out = new Float32Array(n * 2), ord = new Float32Array(n); const fs = parseFloat(cs.fontSize), lh = fs * parseFloat(p1(cs)), rows = Math.max(1, Math.round(box.height / lh));
  for (let q = 0; q < n; q++) { const z = (Math.random() * P.length / 2 | 0) * 2, X = P[z] / k, Y = P[z + 1] / k; out[q * 2] = X + box.left; out[q * 2 + 1] = Y + box.top; ord[q] = clamp((Math.floor(Y / lh) + 1 - X / box.width) / (rows + .2)); } R.setSparks(out, ord);
}
const p1 = cs => parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) || 1.9;

const INK = ['#surah', '#ref', '#scroll'], words = () => $('ayah').children;
let first = true;
// the words appear in reading order, each one as the light reaches it
function write(at) {
  const n = words().length; tl.set(S, { sparkP: 0, sparkOut: 0 }, at).set(S, { sparkOn: 1 }, at).to(S, { sparkP: 1, duration: 6, ease: 'sine.inOut' }, at)
    .to('#surah', { opacity: 1, duration: 2, ease: 'sine.inOut' }, at + 1.4).to(words(), { opacity: 1, duration: 1.5, ease: 'sine.inOut', stagger: { amount: n > 3 ? 2.6 : 1 } }, at + 2.5)
    .to('#ref', { opacity: 1, duration: 1.6, ease: 'sine.inOut' }, at + 4.6).to(S, { sparkOut: 1, duration: 4, ease: 'sine.in' }, at + 5.2).set(S, { sparkOn: 0 }, at + 9.3);
}
function open(a, fromSky) {
  ready = a; stageUi(); fill(a); view('busy-letter'); layout(); try { if (location.hash !== '#' + a.id) history.replaceState(null, '', '#' + a.id); } catch { }
  gsap.set([...INK, ...words()], { opacity: 0 }); if (!R) { view('letter'); gsap.to([...INK, ...words()], { opacity: 1, duration: .8 }); return; }
  aim(); T(); const m = skyOf(a); Object.assign(S, { sparkP: 0, sparkOut: 0, burst: 0, rise: 0, fly: 0, turn: 0, spin: 0, page: 0, burn: 0, hot: 0, flap: 0, curl: 0, open: 0, envFade: 1, sparkOn: 0 });
  if (!fromSky) mood(m, 6, 0);
  // the seal warms and gives way to light
  tl.to(S, { hot: 1, glow: 1.15, duration: 2.4, ease: 'sine.inOut' }, 0).to(S, { envS: 1.07, z: R.stageZ - .8, duration: 5.6, ease: 'sine.inOut' }, 0).fromTo(S, { sheen: -1.2 }, { sheen: 1.4, duration: 3, ease: 'sine.inOut' }, 0)
    .add(() => { sound.seal(); R.sparkMat.uniforms.uFrom.value.copy(R.seal.getWorldPosition(R.mouse)); S.sparkOn = 1; R.dropAt(0, .2, 1.2); }, 2.0)
    .to(S, { burn: 1, duration: 2.2, ease: 'sine.inOut' }, 2.0).to(S, { burst: 1, duration: 4.4, ease: 'sine.out' }, 2.1).to(S, { bloom: .16, ray: .62, sunLit: .42, duration: 3, ease: 'sine.inOut' }, 1.8)
  // the flap lifts
    .add(() => sound.paper(), 3.7).to(S, { flap: 1, duration: 3.2, ease: 'sine.inOut' }, 3.6).to(S, { curl: 1.1, duration: 1.4, ease: 'sine.inOut' }, 3.6).to(S, { curl: -.2, duration: 2.1, ease: 'sine.inOut' }, 5.0).to(S, { open: 1, duration: 3, ease: 'sine.inOut' }, 4.2)
  // the letter rises, and is held a moment in the light
    .set(S, { page: 1 }, 5.0).to(S, { rise: 1, duration: 3.8, ease: 'sine.inOut' }, 6.0).to(S, { ty: 3.45, duration: 4.4, ease: 'sine.inOut' }, 5.6).to(S, { ty: 2.95, duration: 4.4, ease: 'sine.inOut' }, 10.2).add(() => sound.sweep(), 9.2)
  // it comes to the hand
    .to(S, { fly: 1, duration: 4.4, ease: 'sine.inOut' }, 9.6).to(S, { envY: -4.4, envRX: -.22, duration: 4.4, ease: 'sine.inOut' }, 9.8).to(S, { open: 0, duration: 2.4, ease: 'sine.inOut' }, 10.6).add(() => R.dropAt(0, .1, 1.2), 11.6).set(S, { envFade: 0 }, 14.3).to(S, { focus: 1, duration: 4.4, ease: 'sine.inOut' }, 9.6).to(S, { bloom: .055, ray: .4, duration: 4, ease: 'sine.inOut' }, 9.8)
  // and unfolds
    .add(() => sound.paper(), 13.6).to(S, { turn: 1, duration: 3.6, ease: 'sine.inOut' }, 13.5).to('#scroll', { opacity: 1, duration: 2, ease: 'sine.inOut' }, 16.7).add(() => view('letter'), 16.7).add(() => { if (body.dataset.view === 'letter') $('scroll').focus({ preventScroll: true }); }, 16.8);
  write(14.2); tl.timeScale((first ? 1.1 : 1.25) * PACE); first = false;
}
function close(then) {
  if (!cur || body.dataset.view !== 'letter') return; sound.stop(); listenUi(false); view('busy-letter'); try { history.replaceState(null, '', location.pathname + location.search); } catch { }
  if (!R) { cur = null; return then ? then() : view('stage'); }
  const ink = [...INK, '#ayah']; T(); gsap.killTweensOf([...INK, ...words()]); tl.to(ink, { opacity: 0, duration: 1, ease: 'sine.inOut' }, 0).to(S, { sparkOut: 1, duration: .9 }, 0).set(S, { sparkOn: 0 }, .9).add(() => sound.paper(), .7).to(S, { turn: 0, duration: 2.4, ease: 'sine.inOut' }, .6)
    .set(S, { envFade: 1, envY: -4.6, envRX: 0, flap: 1, curl: -.2, open: .7, burn: 1 }, 2.2).to(S, { envY: 0, duration: 4.0, ease: 'sine.inOut' }, 2.2).add(() => R.dropAt(0, .1, 1.3), 2.9).to(S, { fly: 0, duration: 3.2, ease: 'sine.inOut' }, 2.6).to(S, { focus: 0, duration: 3.2, ease: 'sine.inOut' }, 2.6)
    .to(S, { rise: 0, duration: 2.4, ease: 'sine.inOut' }, 5.6).set(S, { page: 0 }, 8.0).to(S, { flap: 0, curl: 0, open: 0, duration: 2.4, ease: 'sine.inOut' }, 7.2).to(S, { burn: 0, hot: .7, duration: 1.8, ease: 'sine.inOut' }, 9.2).to(S, { hot: 0, duration: 2 }, 11)
    .to(S, { envS: 1, z: R.stageZ, glow: .4, bloom: .13, ray: .46, sunLit: .34, duration: 4, ease: 'sine.inOut' }, 5.4).set(words(), { opacity: 0 }, 1.1).set('#ayah', { opacity: 1 }, 1.2).add(() => { cur = null; then ? then() : view('stage'); }, 9.6); tl.timeScale(1.12 * PACE);
}
// the next ayah: the letter folds, turns once in the light, and opens on new words
function turnTo(a) {
  if (!R) return open(a); if (body.dataset.view !== 'letter') return; sound.stop(); listenUi(false); view('busy-letter'); T(); gsap.killTweensOf([...INK, ...words()]); const swap = 3.6;
  tl.to([...INK, '#ayah'], { opacity: 0, duration: 1.1, ease: 'sine.inOut' }, 0).to(S, { sparkOut: 1, duration: 1 }, 0).set(S, { sparkOn: 0 }, 1).add(() => sound.paper(), .7).to(S, { turn: 0, duration: 2.6, ease: 'sine.inOut' }, .6).to(S, { spin: 1, duration: 4.8, ease: 'sine.inOut' }, 1.9).add(() => sound.sweep(), 2.4);
  ready = a; stageUi(); mood(skyOf(a), 5, 1.2);
  tl.add(() => { const was = { ...R.pg }; fill(a); try { history.replaceState(null, '', '#' + a.id); } catch { } const now = layout(); gsap.set([...INK, ...words()], { opacity: 0 }); gsap.set('#ayah', { opacity: 1 }); aim(); R.sparkMat.uniforms.uFrom.value.set(0, 0, -R.rd).applyMatrix4(R.cam.matrixWorld); R.pg = was; gsap.to(was, { x: now.x, y: now.y, w: now.w, h: now.h, split: now.split, tile: now.tile, crown: now.crown, duration: 1.2, ease: 'sine.inOut' });
    write(swap + 2.6); }, swap)
    .fromTo(S, { burst: 0 }, { burst: 1, duration: 3.4, ease: 'sine.out' }, swap + 1.4).set(S, { sparkOn: 1, sparkP: 0, sparkOut: 0 }, swap + 1.4)
    .add(() => sound.paper(), 6.1).to(S, { turn: 1, duration: 3.2, ease: 'sine.inOut' }, 6.0).set(S, { spin: 0 }, 9.3).to('#scroll', { opacity: 1, duration: 1.8, ease: 'sine.inOut' }, 8.9).add(() => view('letter'), 9.0); tl.timeScale(1.15 * PACE);
}

/* ---------- listening, keeping, copying ---------- */
function listenUi(on) { const b = $('listen'); b.classList.toggle('playing', on); if (!on && !(sound.el?.currentTime > 0 && !sound.el.ended)) linesOf(b)?.free(); b.querySelector('span').textContent = on ? 'Pause' : 'Listen'; }
$('listen').onclick = async () => { if (sound.reciting) { sound.pause(); return listenUi(false); } try { listenUi(true); await sound.play(() => { listenUi(false); }); } catch (e) { sound.reciting = false; listenUi(false); toast('The recitation could not play. Please try again.'); } };
const kept = () => store.get().map(i => AY.find(a => a.id === i)).filter(a => a && mayOpen(a));
const keepUi = () => { const k = store.get().includes(cur?.id), b = $('keep'); b.setAttribute('aria-pressed', k); b.querySelector('span').textContent = k ? 'Saved' : 'Save'; }, keptCount = () => { const n = kept().length; $('kept-n').textContent = n || ''; };
$('keep').onclick = () => { let k = store.get(); const had = k.includes(cur.id); k = had ? k.filter(i => i !== cur.id) : [cur.id, ...k]; store.set(k); keepUi(); keptCount(); toast(had ? 'Removed from saved' : 'Saved on this device'); };
$('copy').onclick = async () => { const t = `${cur.verses.map(v => v.ar + ' ﴿' + arNum(v.n) + '﴾').join(' ')}\n\n${cur.verses.map(v => v.en).join(' ')}\n\nQuran ${refOf(cur)} (${cur.surah}). ${byline(cur)}`; try { await navigator.clipboard.writeText(t); toast('Ayah and translation copied'); } catch { toast('Copying is blocked here. You can select the text instead.'); } };
let tt; const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400); };
// one row of a panel: the ayah, its day, and its first words
function row(a, extra) { const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('b'), w = document.createElement('em'), i = document.createElement('i'), s = document.createElement('span'); n.textContent = `${a.surah} ${refOf(a)}`; w.textContent = dateOf(a.day); n.append(w); i.textContent = a.verses[0].ar; i.lang = 'ar'; s.textContent = a.verses[0].en; b.append(n, i, s); b.onclick = () => { li.closest('dialog').close(); go(a); }; li.append(b, ...(extra ? [extra] : [])); return li; }
function keptList() { const k = kept(); $('kept-empty').hidden = k.length > 0; $('kept-list').replaceChildren(...k.map(a => { const x = document.createElement('button'); x.className = 'rm'; x.setAttribute('aria-label', `Remove ${a.surah} ${refOf(a)}`); x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'; x.onclick = () => { store.set(store.get().filter(q => q !== a.id)); keptCount(); keptList(); }; return row(a, x); })); }
function pastList() { const p = passed().reverse(); $('past-empty').hidden = p.length > 0; $('past-list').replaceChildren(...p.map(a => row(a))); } // every day that has gone by, the latest first
const go = a => { const v = body.dataset.view; if (v === 'skies') fall(a, null); else if (v === 'letter') turnTo(a); else if (v === 'stage') present(a); };

/* ---------- eight skies ---------- */
function buildThemes() { $('themes').innerHTML = SKIES.map((s, i) => `<button role="tab" id="sky-${s.id}" data-lines data-i="${i}">${s.name}</button>`).join(''); $('themes').onclick = e => { const b = e.target.closest('button'); if (b) setSky(+b.dataset.i); }; $('nodes').innerHTML = Array.from({ length: 8 }, (_, i) => `<button id="star-${i}" data-i="${i}" aria-pressed="false"><span></span></button>`).join(''); for (const b of $('nodes').children) { b.onclick = () => { if (sel === +b.dataset.i && b.dataset.armed) return fall(starAyah(sel), sel); choose(+b.dataset.i); b.dataset.armed = 1; }; b.onpointerenter = e => { if (e.pointerType === 'mouse') choose(+b.dataset.i); }; b.onfocus = () => { if (b.matches(':focus-visible')) choose(+b.dataset.i); }; } }
const starAyah = i => AY.filter(a => a.theme === SKIES[sky].id)[i];
const tight = () => innerHeight < 480 ? 'low' : innerWidth < 620 ? 'small' : '';
function chartLayout() {
  const W = innerWidth, H = innerHeight, m = tight(), low = m === 'low', small = !!m, r = low ? (H - 168) / 2 : Math.min((W - (small ? 124 : 330)) / 2, (H - (small ? 270 : 250)) / 2, 330), x = low ? W * .33 : W / 2, y = low ? H / 2 + 6 : small ? Math.max(100 + r, H * .35) : (H - 58) / 2 + 12, out = low ? 24 : small ? 30 : 38;
  $('skies').dataset.m = m; if (R) R.cp = { x, y, r };
  [...$('nodes').children].forEach((b, i) => { const a = Math.PI / 2 - i * Math.PI / 4, c = Math.cos(a), s = -Math.sin(a), up = Math.abs(c) < .1, hw = b.firstChild.offsetWidth / 2, side = low || !small; b.style.left = x + c * r + 'px'; b.style.top = y + s * r + 'px'; b.style.setProperty('--lx', (up ? 0 : side ? Math.sign(c) * (26 + hw) : c * 16) + 'px'); b.style.setProperty('--ly', (up ? s * out : side ? s * 14 : Math.abs(s) < .1 ? 30 : s * out) + 'px'); });
  const h = $('heart').style, open = small && sel >= 0, px = v => v + 'px', X = low ? x + r + 96 : x; h.left = px(open ? X : x); h.top = px(open && !low ? y + r + 54 : y); h.width = px(open ? (low ? W - X - 78 : Math.min(W - 36, 350)) : r * (small ? 1.36 : 1.02));
  h.setProperty('--ta', r * (low ? .42 : .34) + 'px'); h.setProperty('--ux', low ? px(x - X) : '50%'); h.setProperty('--uy', low ? '50%' : px(-(r + 54))); $('skies').style.setProperty('--st', small && !low ? px(y + r + 4) : px(y));
}
const brief = (t, n) => t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n)).replace(/[\s,;:–.-]+$/, '') + '…';
function choose(i) { sel = i; if (S) S.sel = i; const a = i < 0 ? null : starAyah(i), s = SKIES[sky], H = $('heart'); H.classList.toggle('chosen', !!a); [...$('nodes').children].forEach((b, j) => { b.setAttribute('aria-pressed', j === i); if (j !== i) delete b.dataset.armed; }); $('t-ar').textContent = s.ar; $('t-name').textContent = a ? `${a.surah} ${refOf(a)}` : s.name; $('t-line').textContent = a ? brief(a.verses.map(v => v.en).join(' '), tight() ? 130 : 118) : s.line; $('t-open').hidden = !a; if (tight()) chartLayout(); }
function setSky(i, first) {
  i = (i + 8) % 8; if (i === sky && !first) return; sky = i; [...$('themes').children].forEach((b, j) => b.setAttribute('aria-selected', j === i)); resync(); $('themes').children[i].scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  AY.filter(a => a.theme === SKIES[i].id).forEach((a, j) => { const b = $('nodes').children[j], small = tight(); b.firstChild.textContent = small ? refOf(a) : `${a.surah} ${refOf(a)}`; b.setAttribute('aria-label', `${a.surah} ${refOf(a)}`); }); choose(-1); chartLayout(); if (!R) return;
  if (!first) { T(); S.chart = 0; tl.to(S, { chart: 1, chartI: 1, duration: 3.2, ease: 'sine.out' }, 0); mood(SKIES[i], 3, 0); gsap.fromTo('#heart,#nodes', { opacity: 0 }, { opacity: 1, duration: 1.8 / PACE, delay: .4 / PACE, ease: 'sine.inOut' }); }
}
function toSkies() {
  if (body.dataset.view !== 'stage') return; view('skies'); setSky(cur ? themeOf(cur) : themeOf(today), true); if (!R) return; sound.sweep(); T(); S.chart = 0;
  tl.to(S, { pitch: innerWidth < innerHeight ? 1.12 : .93, duration: 4.2, ease: 'sine.inOut' }, 0).to(S, { chartI: 1, duration: 1.8, ease: 'sine.inOut' }, 1.9).to(S, { chart: 1, duration: 3.8, ease: 'sine.inOut' }, 1.9).to(S, { envFade: 0, duration: 1.6, ease: 'sine.inOut' }, .5); mood(SKIES[sky], 3.6, .2); gsap.fromTo('#heart,#nodes,#themes,.step', { opacity: 0 }, { opacity: 1, duration: 1.8, delay: 2.6, ease: 'sine.inOut' });
}
function leaveSkies() { if (!R) return view('stage'); view('passing'); sound.sweep(); T(); tl.to(S, { chartI: 0, duration: 1.2, ease: 'sine.inOut' }, 0).to(S, { pitch: 0, duration: 3.8, ease: 'sine.inOut' }, .2).to(S, { envFade: 1, duration: 1.6, ease: 'sine.inOut' }, 1.7).add(() => view('stage'), 3.3); choose(-1); }
function fall(a, i) { // the chosen star comes down and becomes the letter
  if (!R) return open(a); view('passing'); const b = i == null ? { x: innerWidth / 2, y: innerHeight * .2 } : { x: parseFloat($('nodes').children[i].style.left), y: parseFloat($('nodes').children[i].style.top) }; R.cometA = b; S.sel = -9; T(); sound.sweep(); const m = skyOf(a); if (R.mood !== m) mood(m, 3.6, 0);
  tl.to(S, { chartI: 0, duration: 1.4, ease: 'sine.inOut' }, .2).fromTo(S, { comet: 0 }, { comet: 1, duration: 4.4, ease: 'sine.inOut' }, 0).to(S, { pitch: 0, duration: 4, ease: 'sine.inOut' }, .3).to(S, { envFade: 1, duration: 1.8, ease: 'sine.inOut' }, 1.9).set(S, { comet: -1 }, 4.4).to(S, { flash: .12, duration: .5, ease: 'sine.inOut' }, 4.05).to(S, { flash: 0, duration: 1.8, ease: 'sine.inOut' }, 4.55).fromTo(S, { sheen: -1.2 }, { sheen: 1.4, duration: 2.4, ease: 'sine.inOut' }, 4.2).add(() => open(a, true), 5.0);
}

/* ---------- controls ---------- */
function soundUi() { $('sound').setAttribute('aria-pressed', sound.on); }
$('enter').onclick = enter;
$('open').onclick = $('env-hit').onclick = () => { if (body.dataset.view === 'stage') { newDay(); if (ready) open(ready); } }; $('to-today').onclick = () => present(today); $('previous').onclick = () => { newDay(); pastList(); $('past').showModal(); };
$('close').onclick = () => close();
$('skip').onclick = () => { if (tl?.isActive()) gsap.to(tl, { timeScale: 9, duration: .5, ease: 'sine.in' }); };
$('sound').onclick = () => { sound.start(); sound.ambient(!sound.on, 1.4); muted = !sound.on; soundUi(); };
$('back').onclick = () => body.dataset.view === 'skies' ? leaveSkies() : leave(); $('to-kept').onclick = () => { keptList(); $('kept').showModal(); };
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { if (e.target === d) d.close(); });
$('sky-prev').onclick = () => setSky(sky - 1); $('sky-next').onclick = () => setSky(sky + 1); $('t-open').onclick = () => fall(starAyah(sel), sel);
addEventListener('keydown', e => { if (document.querySelector('dialog[open]')) return; const v = body.dataset.view; if (e.key === 'Escape') { if (v === 'letter') close(); else if (v === 'skies') leaveSkies(); } if (v === 'skies' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) setSky(sky + (e.key === 'ArrowLeft' ? -1 : 1)); });
addEventListener('pointermove', e => { if (R) { R.pointer(e.clientX, e.clientY); if (body.dataset.view !== 'letter' && e.pointerType === 'mouse' && performance.now() - (addEventListener.t || 0) > 900) { addEventListener.t = performance.now(); R.ripple(e.clientX, e.clientY, .22); } } }, { passive: true });
$('realm').addEventListener('pointerdown', e => { R?.pointer(e.clientX, e.clientY); R?.ripple(e.clientX, e.clientY, 1.2); const v = body.dataset.view; if (v === 'skies') choose(-1); });
let sx = 0; $('realm').addEventListener('touchstart', e => sx = e.touches[0].clientX, { passive: true }); $('realm').addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - sx; if (body.dataset.view === 'skies' && Math.abs(d) > 60) setSky(sky + (d < 0 ? 1 : -1)); }, { passive: true });
let rz; addEventListener('resize', () => { R?.resize(); clearTimeout(rz); rz = setTimeout(() => { if (cur) layout(); if (!$('skies').hidden) { setSky(sky, true); } if (R && body.dataset.view === 'stage') S.z = R.stageZ; }, 80); });
addEventListener('hashchange', () => { const a = AY.find(q => '#' + q.id === location.hash); if (a && a !== cur && mayOpen(a)) go(a); });
// the moment the date changes, the new day's letter takes the place of the old one, without a reload
function watch() { if (document.hidden || body.dataset.view !== 'stage' || keyOf(new Date()) === dayKey) return; const was = ready; newDay(); if ($('past').open) pastList(); if (ready !== was) { const a = ready; ready = was; present(a); } }
setInterval(watch, 1000); document.addEventListener('visibilitychange', watch);
boot();
