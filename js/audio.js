// Water, wind and paper are all shaped noise; there are no instruments. The recitation drives the light through an analyser.
export class Sound {
  constructor() { this.on = false; this.level = 0; }
  start() {
    if (this.c) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A(); this.out = c.createGain(); this.out.gain.value = 1; this.out.connect(c.destination);
    const n = c.sampleRate * 4, b = this.buf = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l = l * .97 + w * .03; d[i] = l * 3.2 + w * .12; } for (let i = 0; i < 2000; i++) { const f = i / 2000; d[i] = d[i] * f + d[n - 2000 + i] * (1 - f); } }
    this.amb = c.createGain(); this.amb.gain.value = 0; this.amb.connect(this.out);
    const layer = (type, fr, q, g, lf, ld) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = .7 + Math.random() * .5; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = fr; f.Q.value = q; const v = c.createGain(); v.gain.value = g; const o = c.createOscillator(), og = c.createGain(); o.frequency.value = lf; og.gain.value = ld; o.connect(og).connect(v.gain); o.start(); s.connect(f).connect(v).connect(this.amb); s.start(0, Math.random() * 3); };
    layer('lowpass', 340, .4, .34, .07, .14); layer('bandpass', 900, .7, .10, .13, .05); layer('bandpass', 2600, .9, .035, .21, .02); layer('highpass', 5200, .3, .010, .09, .006);
  }
  ambient(v, t = 2.5) { if (!this.c) return; if (this.c.state === 'suspended') this.c.resume(); this.on = v; const g = this.amb.gain, n = this.c.currentTime; g.cancelScheduledValues(n); g.setValueAtTime(g.value, n); g.linearRampToValueAtTime(v ? (this.reciting ? .10 : .42) : 0, n + t); }
  puff({ f0 = 400, f1 = 2400, q = .8, g = .3, t = 1.2, a = .3, type = 'bandpass' } = {}) { if (!this.on || !this.c) return; const c = this.c, n = c.currentTime, s = c.createBufferSource(); s.buffer = this.buf; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, n); f.frequency.exponentialRampToValueAtTime(f1, n + t); const v = c.createGain(); v.gain.setValueAtTime(0, n); v.gain.linearRampToValueAtTime(g, n + t * a); v.gain.exponentialRampToValueAtTime(.0008, n + t); s.connect(f).connect(v).connect(this.out); s.start(n, Math.random() * 2, t + .1); }
  gate() { this.puff({ f0: 90, f1: 420, g: .9, t: 4.2, a: .35, type: 'lowpass' }); this.puff({ f0: 600, f1: 3400, g: .16, t: 5, a: .5 }); }
  seal() { for (let i = 0; i < 9; i++) setTimeout(() => this.puff({ f0: 2600 + Math.random() * 3000, f1: 1500, q: 3, g: .10, t: .07, a: .08 }), i * 38 * Math.random() * 3); this.puff({ f0: 300, f1: 3800, g: .22, t: 1.5, a: .2 }); }
  paper() { for (let i = 0; i < 4; i++) setTimeout(() => this.puff({ f0: 1800 + Math.random() * 1200, f1: 4200, q: .6, g: .09, t: .26, a: .25 }), i * 120); }
  sweep() { this.puff({ f0: 260, f1: 1900, g: .28, t: 1.9, a: .45 }); }
  // recitation
  load(src) { this.stop(); if (!this.el) { this.el = new Audio(); this.el.preload = 'none'; } this.el.src = src; }
  play(onEnd) {
    this.start(); const c = this.c; if (c?.state === 'suspended') c.resume(); if (c && !this.an) { try { const s = c.createMediaElementSource(this.el); this.an = c.createAnalyser(); this.an.fftSize = 512; this.an.smoothingTimeConstant = .75; s.connect(this.an).connect(c.destination); this.data = new Uint8Array(256); } catch { } }
    this.el.onended = () => { this.reciting = false; if (this.on) this.ambient(true, 3); onEnd?.(); }; this.reciting = true; if (this.on) this.ambient(true, 1.2); return this.el.play();
  }
  pause() { this.el?.pause(); this.reciting = false; if (this.on) this.ambient(true, 2); }
  stop() { if (this.el) { this.el.pause(); try { this.el.currentTime = 0; } catch { } } if (this.reciting) { this.reciting = false; if (this.on) this.ambient(true, 2); } }
  tick(dt) { let v = 0; if (this.reciting && this.an) { this.an.getByteFrequencyData(this.data); let s = 0; for (let i = 3; i < 60; i++) s += this.data[i]; v = Math.min(1, s / 57 / 150); } this.level += (v - this.level) * (1 - Math.exp(-dt * (v > this.level ? 9 : 3.5))); return this.level; }
}
