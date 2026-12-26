// ───────── 공통 유틸, 난수, 소리 ─────────
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = (arr, r = Math.random) => arr[Math.floor(r() * arr.length)];
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffle = (arr, r = Math.random) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = {
  get(k, d) { try { const v = localStorage.getItem('skel.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { v === null ? localStorage.removeItem('skel.' + k) : localStorage.setItem('skel.' + k, JSON.stringify(v)); } catch (e) {} },
};
// 받침에 맞는 조사 붙이기: josa('왼팔', '이', '가') → 왼팔이
const josa = (w, a, b) => { const c = String(w).replace(/[^가-힣0-9A-Za-z]+$/, '').slice(-1).charCodeAt(0), k = c - 0xac00; return w + (k >= 0 && k < 11172 ? (k % 28 ? a : b) : b); };
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// 소리는 전부 WebAudio로 합성한다 (외부 파일 없음)
const Snd = {
  ac: null, muted: store.get('mute', false), out: null, lava: null, step: 0, next: 0, mood: 'title',
  init() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume().catch(() => {}); return; }
    try {
      const ac = (this.ac = new (window.AudioContext || window.webkitAudioContext)());
      this.out = ac.createGain(); this.out.gain.value = this.muted ? 0 : 0.6; this.out.connect(ac.destination);
      const nb = (this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)); const d = nb.getChannelData(0); let l = 0;
      for (let i = 0; i < d.length; i++) { l = l * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = l; }
      const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = 0.35;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 170;
      this.lava = ac.createGain(); this.lava.gain.value = 0; s.connect(f); f.connect(this.lava); this.lava.connect(this.out); s.start();
      this.next = ac.currentTime + 0.2;
    } catch (e) { this.ac = null; }
  },
  toggle() { this.muted = !this.muted; store.set('mute', this.muted); if (this.out) this.out.gain.value = this.muted ? 0 : 0.6; return this.muted; },
  tone(f, t = 0.12, type = 'sine', v = 0.2, to = f, delay = 0) {
    const ac = this.ac; if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), n + t);
    g.gain.setValueAtTime(0.0001, n); g.gain.linearRampToValueAtTime(v, n + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, n + t);
    o.connect(g); g.connect(this.out); o.start(n); o.stop(n + t + 0.03);
  },
  hiss(t = 0.15, freq = 1800, v = 0.2, q = 1, delay = 0) {
    const ac = this.ac; if (!ac) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), n = ac.currentTime + delay;
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(0.0001, n + t);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(n, Math.random()); s.stop(n + t + 0.02);
  },
  clack(v = 0.12, p = 1) { this.tone(rnd(820, 1150) * p, 0.05, 'triangle', v); this.tone(rnd(1700, 2300) * p, 0.03, 'sine', v * 0.5); },
  play(k, v = 1) {
    if (!this.ac || v <= 0.02) return;
    switch (k) {
      case 'step': return this.clack(0.05 * v);
      case 'swing': return this.hiss(0.14, 1200, 0.25 * v, 0.8);
      case 'hit': this.tone(190, 0.12, 'square', 0.12 * v, 70); return this.hiss(0.08, 900, 0.3 * v);
      case 'hurt': this.clack(0.2 * v, 0.7); return this.tone(240, 0.18, 'sawtooth', 0.1 * v, 90);
      case 'break': for (let i = 0; i < 9; i++) this.tone(rnd(500, 1500), 0.06, 'triangle', 0.16 * v, rnd(300, 900), i * 0.05 + rnd(0.03)); return;
      case 'pop': return this.tone(330, 0.1, 'sine', 0.2 * v, 760);
      case 'no': this.tone(200, 0.1, 'square', 0.07 * v); return this.tone(150, 0.14, 'square', 0.07 * v, 120, 0.1);
      case 'chest': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.13 * v, f, i * 0.07)); return;
      case 'heal': [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.13 * v, f, i * 0.06)); return;
      case 'magic': this.tone(300, 0.5, 'sine', 0.16 * v, 1200); this.tone(450, 0.5, 'triangle', 0.08 * v, 1800, 0.05); return this.hiss(0.5, 3200, 0.14 * v, 2);
      case 'boom': this.tone(120, 0.7, 'sine', 0.5 * v, 30); return this.hiss(0.6, 300, 0.9 * v, 0.5);
      case 'squish': this.tone(160, 0.16, 'sine', 0.22 * v, 340); return this.hiss(0.1, 500, 0.2 * v);
      case 'push': this.tone(500, 0.6, 'square', 0.08 * v, 1300); for (let i = 0; i < 6; i++) this.tone(rnd(700, 1400), 0.12, 'square', 0.05 * v, rnd(400, 900), 0.4 + i * 0.09); return;
      case 'bell': this.tone(440, 1.6, 'sine', 0.3 * v, 438); this.tone(1108, 1.1, 'sine', 0.14 * v, 1105); return this.tone(660, 1.3, 'triangle', 0.1 * v);
      case 'warn': this.tone(110, 0.6, 'sawtooth', 0.12 * v, 82); return this.tone(116, 0.6, 'sawtooth', 0.1 * v, 86, 0.03);
      case 'cut': this.hiss(0.1, 2600, 0.35 * v, 1.5); return this.tone(420, 0.06, 'triangle', 0.1 * v, 200);
      case 'jump': return this.tone(260, 0.12, 'triangle', 0.1 * v, 420);
      case 'freeze': [1400, 1800, 2300].forEach((f, i) => this.tone(f, 0.4, 'sine', 0.08 * v, f * 0.9, i * 0.05)); return this.hiss(0.6, 5000, 0.2 * v, 3);
      case 'thud': this.tone(82, 0.22, 'sine', 0.34 * v, 36); return this.hiss(0.1, 240, 0.3 * v, 0.6);
      case 'roar': this.tone(120, 0.8, 'sawtooth', 0.16 * v, 52); this.tone(87, 0.9, 'square', 0.08 * v, 40, 0.04); return this.hiss(0.7, 420, 0.4 * v, 0.6);
      case 'scream': this.tone(980, 0.75, 'sawtooth', 0.09 * v, 520); this.tone(1330, 0.7, 'square', 0.05 * v, 610, 0.03); return this.hiss(0.6, 2400, 0.16 * v, 1.5);
      case 'bleat': for (let i = 0; i < 6; i++) this.tone(i % 2 ? 620 : 520, 0.09, 'sawtooth', 0.12 * v, i % 2 ? 560 : 640, i * 0.075); return;
      case 'gasp': this.tone(420, 0.16, 'sine', 0.16 * v, 1150); return this.hiss(0.7, 1500, 0.3 * v, 0.7, 0.18);
      case 'tick': return this.tone(1500, 0.025, 'square', 0.03 * v, 1200);
      case 'fuse': for (let i = 0; i < 9; i++) this.tone(700 + i * 130, 0.05, 'square', 0.1 * v, 700 + i * 130, i * i * -0.009 + i * 0.185); return this.hiss(1, 5200, 0.22 * v, 1.2);
      case 'zap': this.tone(1500, 0.16, 'sawtooth', 0.07 * v, 260); return this.hiss(0.14, 3400, 0.2 * v, 1.4);
      case 'charm': this.tone(220, 1.3, 'sine', 0.14 * v, 880); this.tone(331, 1.3, 'triangle', 0.07 * v, 1320, 0.05); return;
      case 'splash': this.hiss(0.34, 760, 0.42 * v, 0.7); return this.tone(210, 0.18, 'sine', 0.1 * v, 90);
      case 'forge': this.tone(1240, 0.3, 'triangle', 0.16 * v, 1180); this.tone(2470, 0.2, 'sine', 0.08 * v, 2440); return this.hiss(0.05, 4200, 0.3 * v, 2);
      case 'win': [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.14 * v, f, i * 0.13)); return;
    }
  },
  // 뼈 실로폰 배경음: 상황(mood)에 따라 빠르기와 음계가 바뀐다
  music() {
    const ac = this.ac; if (!ac || this.muted || document.hidden) { if (ac) this.next = ac.currentTime + 0.1; return; }
    const M = { title: [0.24, [0, 3, 7, 10, 12, 15], 196], run: [0.2, [0, 2, 3, 7, 8, 12], 174.6], danger: [0.145, [0, 1, 3, 6, 7, 12], 174.6], rest: [0.32, [0, 4, 7, 9, 12, 16], 220], win: [0.2, [0, 4, 7, 12, 14, 16], 261.6] }[this.mood];
    if (!M) return;
    while (this.next < ac.currentTime + 0.12) {
      const s = this.step++, bar = Math.floor(s / 16) % 4, root = M[2] * [1, 1, 0.891, 0.749][bar], dl = this.next - ac.currentTime;
      const h = Math.abs(Math.sin((s % 32) * 12.9898 + bar * 4.1) * 43758.5) % 1;
      if (h > 0.42 || s % 8 === 0) { const f = root * 2 * 2 ** (M[1][Math.floor(h * 97) % M[1].length] / 12); this.tone(f, 0.2, 'triangle', 0.045, f, Math.max(0, dl)); this.tone(f * 4, 0.04, 'sine', 0.014, f * 4, Math.max(0, dl)); }
      if (s % 8 === 0) this.tone(root / 2, 0.4, 'sine', 0.1, root / 2, Math.max(0, dl));
      if (s % 4 === 2) this.hiss(0.03, 4200, 0.03, 2, Math.max(0, dl));
      this.next += M[0];
    }
  },
};
