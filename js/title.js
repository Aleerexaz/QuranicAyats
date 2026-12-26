// While everything loads: only the name, in the dark. Its letters light one after another as the files arrive, and once the last
// is lit the gate appears. Each letter fades by css alone, so it stays smooth even while the scene is being built.
export class Title {
  constructor(el) {
    const w = el.querySelector('.name'); this.el = el; this.n = 0; this.want = 0;
    this.ink = [...w.textContent].map(c => { const s = document.createElement('span'); s.textContent = c; w.append(s); return s; }); w.firstChild.remove(); this.ink = this.ink.filter(s => s.textContent.trim());
    this.held = 1; const go = () => { if (!this.held) return; this.held = 0; w.classList.add('set'); setTimeout(() => this.light(), 500); }; document.fonts.load('600 40px Messiri', 'L').then(go, go); setTimeout(go, 1500); // not before its own typeface is here
  }
  // how far the loading has come, 0 to 1
  to(p) { this.want = Math.max(this.want, Math.min(1, p)); this.el.setAttribute('aria-valuenow', Math.round(this.want * 100)); this.light(); }
  light() {
    if (this.held || this.busy) return; if (this.n >= this.ink.length) return this.full?.(); if (this.n >= Math.floor(this.want * this.ink.length + .001)) return;
    this.busy = 1; this.ink[this.n++].classList.add('lit'); setTimeout(() => { this.busy = 0; this.light(); }, 110);
  }
  // resolves when the whole name is lit and it is time to go in
  done() { return new Promise(ok => { this.full = () => { this.full = null; setTimeout(() => { this.el.classList.add('open'); ok(); setTimeout(() => this.el.remove(), 2000); }, 900); }; this.to(1); }); }
}
