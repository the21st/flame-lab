'use strict';
(function () {
/* =========================================================
   FLAME LAB — a safe fire sandbox
   World is 1200 x 800 units, scaled to the screen.
   ========================================================= */
const W = 1200, H = 800, GROUND = 700, CELL = 10, GW = W / CELL, GH = H / CELL;
const DT = 1 / 60, GRAV = 1500, MAXP = 2600;
const TUNE = { heat: 0.65, side: 0.6 };
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

/* ===================== SOUND ===================== */
const Sound = {
  ctx: null, master: null, noiseBuf: null, loops: {}, last: {},
  muted: localStorage.getItem('flamelab.muted') === '1',
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(c.destination);
    const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = b;
    this.loops.roar = this.loop('lowpass', 420, 0.7);
    this.loops.wind = this.loop('bandpass', 650, 0.5);
    this.loops.hiss = this.loop('highpass', 2200, 0.5);
    this.loops.water = this.loop('bandpass', 2600, 1.0);
  },
  loop(type, f, q) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.master); s.start();
    return { g, fl, v: 0 };
  },
  setLoop(name, v) {
    const l = this.loops[name]; if (!l) return;
    if (Math.abs(l.v - v) < 0.01) return; l.v = v;
    l.g.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
  },
  ok(name, gap) { const t = performance.now(); if (this.last[name] && t - this.last[name] < gap) return false; this.last[name] = t; return !!this.ctx; },
  noise(dur, type, f, gain, o = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t);
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    fl.Q.value = o.q || 1;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.master);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  },
  tone(f1, f2, dur, gain, type = 'sine', delay = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  crackle(v = 1) { this.noise(rand(0.012, 0.045), 'bandpass', rand(1200, 5000), 0.22 * v, { q: rand(1, 4) }); },
  strike() { if (this.ok('strike', 200)) { this.noise(0.4, 'highpass', 2500, 0.5, { f2: 6000 }); this.whoosh(0.4); } },
  whoosh(v = 1) { if (this.ok('whoosh', 120)) this.noise(0.7, 'lowpass', 180, 0.55 * v, { f2: 1600, attack: 0.06 }); },
  scrape() { if (this.ok('scrape', 70)) this.noise(0.07, 'highpass', 4000, 0.22); },
  pop() { if (this.ok('pop', 25)) { this.tone(rand(500, 900), 120, 0.09, 0.4, 'triangle'); this.noise(0.03, 'highpass', 2000, 0.3); } },
  sizzle() { if (this.ok('sizzle', 350)) this.noise(0.5, 'highpass', 3500, 0.22, { attack: 0.02 }); },
  splash() { if (this.ok('splash', 150)) this.noise(0.45, 'bandpass', 900, 0.55, { q: 0.8, f2: 300 }); },
  boom() { if (!this.ctx) return; this.noise(1.3, 'lowpass', 420, 1, { f2: 50, attack: 0.01 }); for (let i = 0; i < 12; i++) setTimeout(() => this.crackle(1.6), 250 + Math.random() * 900); },
  whistle() { this.tone(rand(500, 700), rand(1600, 2200), 1.0, 0.07, 'sine'); },
  click() { this.noise(0.025, 'highpass', 3000, 0.35); },
  out() { if (this.ok('out', 150)) this.noise(0.3, 'bandpass', 1300, 0.25, { f2: 350 }); },
  jingle() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f * 1.01, 0.4, 0.22, 'triangle', i * 0.11)); },
  toggle() {
    this.muted = !this.muted; localStorage.setItem('flamelab.muted', this.muted ? '1' : '0');
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.8;
  }
};

/* ===================== SPRITES ===================== */
function radial(r, g, b, size = 64, mid = 0.35) {
  const c = mk(size, size), x = c.getContext('2d');
  const gr = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(mid, `rgba(${r},${g},${b},0.6)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, size, size); return c;
}
const FLAME_S = [radial(255, 250, 225), radial(255, 215, 110), radial(255, 150, 40), radial(235, 85, 20), radial(160, 35, 10)];
const BLUE_S = [radial(215, 235, 255), radial(90, 150, 255)];
const SMOKE_S = radial(80, 78, 75, 64, 0.5), SMOKE_D = radial(18, 16, 15, 64, 0.5), STEAM_S = radial(235, 240, 245, 64, 0.5);
const GLOW_S = radial(255, 140, 50, 128, 0.25), REDGLOW_S = radial(255, 60, 20, 64, 0.5);
const FW_COLORS = [[255, 70, 70], [80, 200, 255], [120, 255, 120], [255, 220, 80], [255, 110, 255], [255, 255, 255], [255, 150, 40]];
const FW_S = FW_COLORS.map(c => radial(c[0], c[1], c[2], 32, 0.3));

function rr(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function lg(g, y0, y1, stops) { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s)); return gr; }
function blob(g, cx, cy, rx, ry, n, j) {
  g.beginPath();
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, r = 1 - Math.random() * j; const x = cx + Math.cos(a) * rx * r, y = cy + Math.sin(a) * ry * r; i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.closePath();
}

const DRAW = {
  log(g, w, h) {
    rr(g, 0, 0, w, h, h * 0.45); g.fillStyle = lg(g, 0, h, ['#8a5a32', '#5e3a1c', '#3e240f']); g.fill();
    g.strokeStyle = 'rgba(30,15,5,.6)'; g.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) { const y = rand(4, h - 4), x = rand(6, w * 0.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(20, 60), y + rand(-2, 2)); g.stroke(); }
    const cx = w - h * 0.38; g.beginPath(); g.ellipse(cx, h / 2, h * 0.34, h * 0.47, 0, 0, 7); g.fillStyle = '#d6a466'; g.fill();
    g.strokeStyle = '#a0703c'; g.lineWidth = 1.3;
    for (let r = 0.3; r < 1; r += 0.3) { g.beginPath(); g.ellipse(cx, h / 2, h * 0.34 * r, h * 0.47 * r, 0, 0, 7); g.stroke(); }
  },
  plank(g, w, h) {
    g.fillStyle = lg(g, 0, h, ['#d8ad70', '#b9874a']); g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(110,70,30,.5)'; g.lineWidth = 1;
    for (let i = 0; i < 3; i++) { const y = rand(3, h - 3); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + rand(-3, 3), w * 0.6, y + rand(-3, 3), w, y); g.stroke(); }
    g.fillStyle = '#555'; [6, w - 8].forEach(x => { g.beginPath(); g.arc(x, h / 2, 1.8, 0, 7); g.fill(); });
    g.strokeStyle = '#8a5a2a'; g.strokeRect(0.5, 0.5, w - 1, h - 1);
  },
  block(g, w, h) {
    g.fillStyle = lg(g, 0, h, ['#e0b273', '#bf8c4c']); g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,75,30,.45)'; g.lineWidth = 1; const vert = h > w;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      if (vert) { const x = rand(3, w - 3); g.moveTo(x, 0); g.bezierCurveTo(x + rand(-4, 4), h * 0.3, x + rand(-4, 4), h * 0.6, x, h); }
      else { const y = rand(3, h - 3); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + rand(-4, 4), w * 0.6, y + rand(-4, 4), w, y); }
      g.stroke();
    }
    g.strokeStyle = '#8a5a28'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
  },
  twig(g, w, h) {
    g.lineCap = 'round'; g.strokeStyle = '#6b4423'; g.lineWidth = h * 0.6;
    g.beginPath(); g.moveTo(h * 0.4, h * 0.6); g.quadraticCurveTo(w * 0.5, h * 0.35, w - h * 0.4, h * 0.55); g.stroke();
    g.lineWidth = h * 0.3;
    g.beginPath(); g.moveTo(w * 0.62, h * 0.5); g.lineTo(w * 0.75, h * 0.12); g.stroke();
    g.beginPath(); g.moveTo(w * 0.3, h * 0.5); g.lineTo(w * 0.22, h * 0.15); g.stroke();
  },
  tinder(g, w, h) {
    const cols = ['#d9c27a', '#c9a85a', '#e8d590', '#b08d48', '#a07a3a']; g.lineWidth = 1.3;
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = cols[i % 5]; const cx = w / 2 + rand(-w * 0.2, w * 0.2), cy = h * 0.6 + rand(-h * 0.2, h * 0.2);
      g.beginPath(); g.moveTo(cx - rand(5, w * 0.32), cy + rand(-h * 0.3, h * 0.3));
      g.quadraticCurveTo(cx, cy - rand(0, h * 0.5), cx + rand(5, w * 0.32), cy + rand(-h * 0.3, h * 0.3)); g.stroke();
    }
  },
  cotton(g, w, h) {
    [[.3, .6, .3], [.6, .55, .32], [.45, .35, .3], [.7, .7, .25], [.25, .75, .22]].forEach(([x, y, r]) => {
      const gr = g.createRadialGradient(x * w - 2, y * h - 2, 1, x * w, y * h, r * w); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#d4d4dc');
      g.fillStyle = gr; g.beginPath(); g.arc(x * w, y * h, r * w * 0.9, 0, 7); g.fill();
    });
  },
  paper(g, w, h, news) {
    blob(g, w / 2, h / 2, w / 2 - 1, h / 2 - 1, 14, 0.22); g.fillStyle = news ? '#dcd7c8' : '#f6f3ea'; g.fill();
    g.strokeStyle = '#9a958a'; g.lineWidth = 1; g.stroke(); g.strokeStyle = 'rgba(120,115,100,.6)';
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(rand(w * .2, w * .8), rand(h * .2, h * .8)); g.lineTo(rand(w * .2, w * .8), rand(h * .2, h * .8)); g.stroke(); }
    if (news) { g.fillStyle = 'rgba(60,60,60,.55)'; for (let i = 0; i < 8; i++) g.fillRect(rand(w * .18, w * .55), rand(h * .2, h * .75), rand(8, 16), 2); }
  },
  news(g, w, h) { DRAW.paper(g, w, h, true); },
  box(g, w, h) {
    g.fillStyle = lg(g, 0, h, ['#d2a76a', '#b48548']); g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8a6232'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    g.beginPath(); g.moveTo(0, h * 0.22); g.lineTo(w, h * 0.22); g.stroke();
    g.fillStyle = 'rgba(235,210,150,.85)'; g.fillRect(w * 0.44, 0, w * 0.12, h * 0.5);
    g.fillStyle = '#6a4a22'; g.font = `bold ${h * 0.25}px sans-serif`; g.textAlign = 'center'; g.fillText('↑↑', w * 0.25, h * 0.72);
  },
  pinecone(g, w, h) {
    g.fillStyle = '#6b4523'; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.45, h * 0.48, 0, 0, 7); g.fill();
    g.fillStyle = '#8f5e2e';
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) { const x = w * (0.28 + c * 0.22) + (r % 2 ? w * 0.08 : -w * 0.03), y = h * (0.16 + r * 0.17); g.beginPath(); g.ellipse(x, y, w * 0.1, h * 0.07, 0, 0, 7); g.fill(); }
  },
  coal(g, w, h) {
    blob(g, w / 2, h / 2, w / 2 - 1, h / 2 - 1, 9, 0.25); g.fillStyle = lg(g, 0, h, ['#3a3a40', '#141416']); g.fill();
    g.fillStyle = 'rgba(200,200,230,.25)'; g.beginPath(); g.ellipse(w * .35, h * .3, w * .12, h * .08, -0.4, 0, 7); g.fill();
  },
  charcoal(g, w, h) {
    rr(g, 0, 0, w, h, h * 0.4); g.fillStyle = lg(g, 0, h, ['#2c241e', '#120d0a']); g.fill();
    g.strokeStyle = '#4a3a30'; g.lineWidth = 1;
    for (let i = 0; i < w / 8; i++) { const x = rand(4, w - 4); g.beginPath(); g.moveTo(x, rand(1, h * 0.4)); g.lineTo(x + rand(-3, 3), rand(h * 0.6, h - 1)); g.stroke(); }
  },
  rock(g, w, h) {
    blob(g, w / 2, h / 2 + 1, w / 2 - 1, h / 2 - 1, 10, 0.18); g.fillStyle = lg(g, 0, h, ['#9a9a9e', '#606066']); g.fill();
    g.strokeStyle = '#4a4a50'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(w * .35, h * .3, w * .15, h * .1, -0.3, 0, 7); g.fill();
  },
  ice(g, w, h) {
    rr(g, 1, 1, w - 2, h - 2, 6); g.fillStyle = 'rgba(190,230,255,.88)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.75)'; rr(g, w * .18, h * .15, w * .25, h * .12, 3); g.fill();
    g.strokeStyle = 'rgba(120,180,230,.7)'; g.beginPath(); g.moveTo(w * .3, h * .62); g.lineTo(w * .6, h * .42); g.lineTo(w * .7, h * .76); g.stroke();
  },
  candle(g, w, h, color) {
    const top = h * 0.1; color = color || '#f6efe0';
    rr(g, 0, top, w, h - top, 4); g.fillStyle = color; g.fill();
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(0,0,0,.18)'); gr.addColorStop(.4, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(0,0,0,.22)');
    g.fillStyle = gr; g.fill();
    g.fillStyle = color; g.beginPath(); g.ellipse(w * .28, top + 7, 3, 8, 0, 0, 7); g.fill();
    g.strokeStyle = '#222'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, top + 1); g.lineTo(w / 2 + 1, 0); g.stroke();
  },
  cakeCandle(g, w, h, color) {
    const top = h * 0.14; color = color || '#6ad';
    g.fillStyle = color; g.fillRect(0, top, w, h - top);
    g.save(); g.beginPath(); g.rect(0, top, w, h - top); g.clip(); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2.5;
    for (let y = top; y < h + w; y += 9) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y - w * 0.9); g.stroke(); }
    g.restore();
    g.strokeStyle = '#222'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(w / 2, top); g.lineTo(w / 2, 0); g.stroke();
  },
  kernel(g, w, h) {
    g.fillStyle = '#f0b62a'; g.beginPath(); g.moveTo(w / 2, 0); g.quadraticCurveTo(w, h * .5, w / 2, h); g.quadraticCurveTo(0, h * .5, w / 2, 0); g.fill();
    g.fillStyle = '#fff3c0'; g.beginPath(); g.ellipse(w * .45, h * .7, w * .15, h * .15, 0, 0, 7); g.fill();
  },
  popcorn(g, w, h) {
    [[.3, .58, .27], [.62, .48, .29], [.5, .72, .25], [.74, .7, .21], [.4, .33, .23]].forEach(([x, y, r]) => {
      g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(x * w, y * h, r * w, 0, 7); g.fill(); g.strokeStyle = '#e2d3b0'; g.lineWidth = 1; g.stroke();
    });
    g.fillStyle = '#f2c94c'; g.beginPath(); g.arc(w * .5, h * .62, w * .08, 0, 7); g.fill();
  },
  rocket(g, w, h, color) {
    color = color || '#e33'; const bx = w * 0.18, bw = w * 0.64, top = h * 0.2, bot = h * 0.76;
    g.strokeStyle = '#555'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, bot); g.quadraticCurveTo(w * 0.75, h * 0.88, w / 2, h); g.stroke();
    g.fillStyle = '#333';
    g.beginPath(); g.moveTo(bx, bot - 14); g.lineTo(0, bot + 2); g.lineTo(bx, bot); g.fill();
    g.beginPath(); g.moveTo(bx + bw, bot - 14); g.lineTo(w, bot + 2); g.lineTo(bx + bw, bot); g.fill();
    g.fillStyle = color; g.fillRect(bx, top, bw, bot - top);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(bx, top + (bot - top) * 0.45, bw, 4);
    const gr = g.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, 'rgba(0,0,0,.25)'); gr.addColorStop(.45, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(0,0,0,.3)');
    g.fillStyle = gr; g.fillRect(bx, top, bw, bot - top);
    g.fillStyle = '#ffd34d'; g.beginPath(); g.moveTo(bx - 1, top); g.lineTo(w / 2, 0); g.lineTo(bx + bw + 1, top); g.fill();
  },
  fountain(g, w, h, color) {
    color = color || '#3a8'; g.fillStyle = color;
    g.beginPath(); g.moveTo(w * 0.28, h * 0.18); g.lineTo(w * 0.72, h * 0.18); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
    g.save(); g.clip(); g.fillStyle = 'rgba(255,230,90,.9)'; for (let y = h * 0.35; y < h; y += 12) g.fillRect(0, y, w, 4); g.restore();
    g.fillStyle = '#ddd'; g.fillRect(w * 0.28, h * 0.12, w * 0.44, h * 0.08);
    g.strokeStyle = '#555'; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, h * 0.12); g.quadraticCurveTo(w * 0.65, h * 0.05, w * 0.55, 0); g.stroke();
  },
  balloon(g, w, h) {
    const gr = g.createRadialGradient(w * .35, h * .3, 2, w * .5, h * .45, w * .55); gr.addColorStop(0, '#9fd8ff'); gr.addColorStop(1, '#1f6fd0');
    g.fillStyle = gr; g.beginPath(); g.ellipse(w / 2, h * 0.44, w * 0.47, h * 0.42, 0, 0, 7); g.fill();
    g.fillStyle = '#1f6fd0'; g.beginPath(); g.moveTo(w / 2, h * 0.84); g.lineTo(w / 2 - 5, h); g.lineTo(w / 2 + 5, h); g.fill();
    g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(w * .33, h * .26, w * .08, h * .12, -0.5, 0, 7); g.fill();
  },
  table(g, w, h) {
    g.fillStyle = '#5a3418'; g.fillRect(40, 20, 26, h - 20); g.fillRect(w - 66, 20, 26, h - 20);
    g.fillStyle = '#4a2a12'; g.fillRect(60, 40, w - 120, 14);
    rr(g, 0, 0, w, 26, 6); g.fillStyle = lg(g, 0, 26, ['#a0683a', '#6e4220']); g.fill();
    g.strokeStyle = 'rgba(60,30,10,.5)'; g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(rand(10, w * .4), rand(5, 20)); g.lineTo(rand(w * .5, w - 10), rand(5, 20)); g.stroke(); }
  },
  cake(g, w, h) {
    g.fillStyle = '#e8e8f0'; g.beginPath(); g.ellipse(w / 2, h - 7, w / 2, 7, 0, 0, 7); g.fill();
    rr(g, 14, 6, w - 28, h - 16, 14); g.fillStyle = '#f7b5c8'; g.fill();
    g.fillStyle = '#c45a7f'; g.fillRect(14, h * 0.52, w - 28, 10);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(14, 20);
    for (let x = 14; x <= w - 14; x += 20) g.quadraticCurveTo(x + 10, 34 + rand(-3, 6), x + 20, 20);
    g.lineTo(w - 14, 6); g.lineTo(14, 6); g.closePath(); g.fill();
    rr(g, 14, 2, w - 28, 16, 8); g.fill();
    const cols = ['#f44', '#4af', '#fd3', '#5d5', '#f6f'];
    for (let i = 0; i < 40; i++) { g.fillStyle = cols[i % 5]; g.fillRect(rand(22, w - 30), rand(40, h - 20), 5, 2); }
  },
  grate(g, w, h) {
    g.fillStyle = '#2a2a2e'; g.fillRect(0, 0, w, 8);
    for (let x = 6; x < w; x += 22) g.fillRect(x, 0, 6, 16);
    g.fillRect(10, 0, 10, h); g.fillRect(w - 20, 0, 10, h);
    g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(0, 0, w, 2);
  },
  burner(g, w, h) {
    rr(g, 0, 6, w, h - 6, 8); g.fillStyle = lg(g, 6, h, ['#9aa3ad', '#4a525c']); g.fill();
    g.fillStyle = '#2a2e33'; g.fillRect(8, 0, w - 16, 10);
    g.fillStyle = '#1a1c20'; for (let x = 18; x < w - 12; x += 16) { g.beginPath(); g.arc(x, 4, 3, 0, 7); g.fill(); }
    g.fillStyle = '#d33'; g.beginPath(); g.arc(w - 24, h * 0.6, 8, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(w - 25, h * 0.6 - 7, 2, 7);
    g.fillStyle = '#ffd34d'; g.font = 'bold 14px sans-serif'; g.textAlign = 'left'; g.fillText('BURNER', 12, h * 0.72);
  },
  pan(g, w, h) {
    rr(g, 0, 0, w, h, 6); g.fillStyle = lg(g, 0, h, ['#55595f', '#1e2024']); g.fill();
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(4, 1, w - 8, 2);
  },
  pillar(g, w, h) {
    const n = Math.round(h / 30);
    for (let i = 0; i < n; i++) { blob(g, w / 2, h - 15 - i * (h / n), w / 2, h / n / 2 + 2, 9, 0.12); g.fillStyle = i % 2 ? '#7d7d82' : '#6a6a70'; g.fill(); g.strokeStyle = '#444'; g.stroke(); }
  }
};

/* ===================== ITEM TYPES ===================== */
const TYPES = {};
function def(key, o) {
  TYPES[key] = Object.assign({
    key, name: key, w: 40, h: 40, ignite: null, fuel: 10, heat: 0.3, flame: 1, smoke: 0.3,
    conduct: 1.5, burnTemp: 1.2, spread: 1, shrink: 'late', remains: 'ash'
  }, o);
}
def('candle', { name: 'Candle', w: 26, h: 80, ignite: .35, fuel: 900, heat: .3, flame: 0, smoke: 0, candle: true, conduct: 5, sampleTop: true, blowOut: true, shrink: 'vert', remains: null, draw: DRAW.candle, spread: 3 });
def('cakeCandle', { name: 'Cake candle', w: 12, h: 44, ignite: .35, fuel: 400, heat: .22, flame: 0, smoke: 0, candle: true, conduct: 5, sampleTop: true, blowOut: true, shrink: 'vert', remains: null, draw: DRAW.cakeCandle, spread: 3 });
def('paper', { name: 'Paper', w: 40, h: 34, ignite: .3, fuel: 5, heat: .28, flame: 1.3, conduct: 3, spread: 2.5, shrink: 'all', draw: DRAW.paper });
def('newspaper', { name: 'Newspaper', w: 54, h: 40, ignite: .3, fuel: 7, heat: .3, flame: 1.3, conduct: 3, spread: 2.2, shrink: 'all', draw: DRAW.news });
def('cardboard', { name: 'Box', w: 80, h: 60, ignite: .42, fuel: 14, heat: .32, flame: 1.1, conduct: 1.5, spread: .9, shrink: 'late', draw: DRAW.box });
def('tinder', { name: 'Dry grass', w: 64, h: 24, ignite: .28, fuel: 7, heat: .3, flame: 1.3, conduct: 3, spread: 2, sparkCatch: true, smoke: .7, shrink: 'all', draw: DRAW.tinder });
def('cotton', { name: 'Cotton', w: 30, h: 24, ignite: .28, fuel: 4, heat: .24, flame: 1.1, conduct: 3, spread: 2.5, sparkCatch: true, shrink: 'all', draw: DRAW.cotton });
def('leaf', { name: 'Dry leaf', w: 36, h: 32, ignite: .3, fuel: 3, heat: .22, flame: 1.2, conduct: 3, spread: 3, sparkCatch: true, smoke: .6, shrink: 'all', emoji: '🍂' });
def('twig', { name: 'Twig', w: 90, h: 12, ignite: .5, fuel: 10, heat: .32, flame: 1, conduct: 1.6, spread: 1.3, shrink: 'late', draw: DRAW.twig });
def('log', { name: 'Log', w: 150, h: 34, ignite: 1.0, fuel: 70, heat: .42, flame: 1, conduct: .4, spread: .35, shrink: 'none', remains: 'charcoal', draw: DRAW.log });
def('plank', { name: 'Plank', w: 140, h: 14, ignite: .65, fuel: 30, heat: .36, flame: 1, conduct: 1, spread: .6, shrink: 'late', draw: DRAW.plank });
def('block', { name: 'Wood block', w: 50, h: 50, ignite: .65, fuel: 35, heat: .36, flame: 1, conduct: 1.2, spread: .5, shrink: 'late', draw: DRAW.block, areaFuel: true });
def('pinecone', { name: 'Pine cone', w: 30, h: 40, ignite: .5, fuel: 18, heat: .33, flame: 1.1, conduct: 1.2, spread: .9, shrink: 'all', draw: DRAW.pinecone });
def('coal', { name: 'Coal', w: 34, h: 26, ignite: 1.1, fuel: 150, heat: .5, flame: .25, conduct: .5, spread: .25, shrink: 'all', ember: true, smoke: .1, draw: DRAW.coal });
def('charcoal', { name: 'Charcoal', w: 150, h: 22, ignite: .5, fuel: 40, heat: .38, flame: .22, conduct: 1, spread: 1, shrink: 'all', ember: true, smoke: .1, draw: DRAW.charcoal, areaFuel: true, noDrawer: true });
def('rock', { name: 'Rock', w: 50, h: 36, conduct: .6, draw: DRAW.rock });
def('ice', { name: 'Ice cube', w: 40, h: 38, melts: true, conduct: 1.2, draw: DRAW.ice });
def('spoon', { name: 'Spoon', w: 44, h: 44, metal: true, conduct: 2.5, emoji: '🥄' });
def('coin', { name: 'Coin', w: 34, h: 34, metal: true, conduct: 2.5, emoji: '🪙' });
def('apple', { name: 'Apple', w: 40, h: 42, bakes: true, conduct: .8, emoji: '🍎' });
def('sock', { name: 'Sock', w: 40, h: 42, ignite: .4, fuel: 8, heat: .26, flame: 1.1, conduct: 2, spread: 1.5, shrink: 'all', emoji: '🧦' });
def('book', { name: 'Book', w: 44, h: 48, ignite: .55, fuel: 25, heat: .32, flame: .9, conduct: .8, spread: .5, shrink: 'late', emoji: '📕' });
def('teddy', { name: 'Teddy', w: 52, h: 54, ignite: .45, fuel: 18, heat: .3, flame: 1.1, conduct: 1.2, spread: .8, shrink: 'late', smoke: .6, emoji: '🧸' });
def('duck', { name: 'Rubber duck', w: 46, h: 44, ignite: .6, fuel: 15, heat: .3, flame: .8, smoke: 2.2, darkSmoke: true, conduct: 1, spread: .7, shrink: 'all', emoji: '🦆' });
def('balloon', { name: 'Water balloon', w: 40, h: 46, balloon: true, conduct: 2, draw: DRAW.balloon });
def('kernel', { name: 'Popcorn kernel', w: 12, h: 12, kernel: true, conduct: 1, draw: DRAW.kernel });
def('popcorn', { name: 'Popcorn', w: 26, h: 22, ignite: 1.2, fuel: 4, heat: .2, flame: .9, conduct: 1.5, spread: 2, shrink: 'all', draw: DRAW.popcorn, noDrawer: true });
def('marshmallow', { name: 'Marshmallow', w: 34, h: 30, float: true, marsh: true, fuel: 6, heat: .2, flame: 1, conduct: 1.5, spread: 2, shrink: 'all' });
def('rocket', { name: 'Rocket', w: 22, h: 76, ignite: .3, fuel: 2, rocket: true, flame: 0, heat: 0, conduct: 3, sampleBottom: true, shrink: 'none', remains: null, draw: DRAW.rocket });
def('fountain', { name: 'Fountain', w: 40, h: 44, ignite: .3, fuel: 8, fountain: true, flame: 0, heat: .05, conduct: 3, sampleTop: true, shrink: 'none', remains: null, draw: DRAW.fountain });
// scenery
def('table', { static: true, w: 700, h: 220, draw: DRAW.table, noDrawer: true, conduct: .3 });
def('cake', { static: true, w: 300, h: 110, draw: DRAW.cake, noDrawer: true, conduct: .3 });
def('grate', { static: true, metal: true, w: 260, h: 36, draw: DRAW.grate, noDrawer: true, conduct: 2 });
def('burner', { static: true, w: 200, h: 46, burner: true, draw: DRAW.burner, noDrawer: true, conduct: 0 });
def('pan', { static: true, metal: true, w: 300, h: 18, draw: DRAW.pan, noDrawer: true, conduct: 2.5, panHandle: true });
def('pillar', { static: true, w: 60, h: 150, draw: DRAW.pillar, noDrawer: true, conduct: .4 });
def('pitstone', { static: true, w: 64, h: 40, draw: DRAW.rock, noDrawer: true, conduct: .4 });
def('wall', { static: true, w: 8, h: 30, invisible: true, noDrawer: true, conduct: 0 });

const ALL_ITEMS = ['candle', 'paper', 'newspaper', 'cardboard', 'tinder', 'cotton', 'leaf', 'twig', 'log', 'plank', 'block',
  'pinecone', 'coal', 'book', 'sock', 'teddy', 'duck', 'marshmallow', 'kernel', 'rocket', 'fountain', 'balloon', 'ice', 'rock', 'spoon', 'coin', 'apple'];

const spriteCache = new Map();
function getSprite(key, w, h, color) {
  const T = TYPES[key];
  const id = key + '|' + Math.round(w) + '|' + Math.round(h) + '|' + (color || '');
  let s = spriteCache.get(id); if (s) return s;
  const S = 2, c = mk(w * S, h * S), g = c.getContext('2d'); g.scale(S, S);
  if (T.emoji) { g.font = `${Math.min(w, h) * 0.92}px ${EMOJI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(T.emoji, w / 2, h / 2 + h * 0.04); }
  else if (T.draw) T.draw(g, w, h, color);
  const ch = mk(c.width, c.height), cg = ch.getContext('2d');
  cg.drawImage(c, 0, 0); cg.globalCompositeOperation = 'source-atop'; cg.fillStyle = 'rgba(22,14,9,0.92)'; cg.fillRect(0, 0, ch.width, ch.height);
  s = { img: c, char: ch }; spriteCache.set(id, s); return s;
}
const iconCache = {};
function itemIcon(key) {
  if (iconCache[key]) return iconCache[key];
  const T = TYPES[key];
  let c;
  if (T.marsh) {
    c = mk(64, 64); const g = c.getContext('2d');
    g.strokeStyle = '#7a5230'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(26, 26); g.lineTo(58, 60); g.stroke();
    rr(g, 8, 10, 34, 30, 8); g.fillStyle = '#fffdf5'; g.fill(); g.strokeStyle = '#ddd'; g.lineWidth = 2; g.stroke();
  } else c = getSprite(key, T.w, T.h).img;
  return (iconCache[key] = c.toDataURL());
}

/* ===================== WORLD STATE ===================== */
let objects = [], parts = [], texts = [];
let nextId = 1, simTime = 0;
let stats = { popped: 0, launched: 0, tested: {}, power: 0, maxPower: 0 };
let level = null, levelIdx = -1, goalDone = false, anyDead = false;
let heat = new Float32Array(GW * GH), heat2 = new Float32Array(GW * GH);

function spawn(key, cx, bottom, opt = {}) {
  const T = TYPES[key]; const w = opt.w || T.w, h = opt.h || T.h;
  const o = {
    id: nextId++, key, T, x: cx - w / 2, y: bottom - h, w, h, bw: w, bh: h, vx: opt.vx || 0, vy: opt.vy || 0,
    temp: opt.temp || 0, env: 0, burning: false, intensity: 0, fuel: 0, maxFuel: 1, char: 0, moisture: opt.wet || 0,
    held: false, alive: true, toast: 0, heatTime: 0, color: opt.color, blown: false, blowT: 0,
    popAt: 0.36 + Math.random() * 0.2, flying: false, flyT: 0, melt: 1, grounded: false
  };
  let fuel = T.fuel || 0; if (T.areaFuel) fuel *= (w * h) / (T.w * T.h);
  o.fuel = o.maxFuel = Math.max(0.5, fuel);
  o.spr = getSprite(key, w, h, opt.color);
  objects.push(o);
  if (opt.lit) { o.burning = true; o.intensity = opt.lit === true ? 1 : opt.lit; o.temp = T.burnTemp; }
  return o;
}
// drop an item onto whatever is under it
function place(key, cx, opt = {}) {
  const T = TYPES[key]; const w = opt.w || T.w; let b = GROUND;
  for (const o of objects) { if (o.T.invisible) continue; if (o.x < cx + w / 2 && o.x + o.w > cx - w / 2) b = Math.min(b, o.y); }
  return spawn(key, cx, b, opt);
}

/* ===================== HEAT GRID ===================== */
const HMAX = 1.7; // heat saturates: piling on more fire gives diminishing returns
function addHeat(x, y, a) { const cx = (x / CELL) | 0, cy = (y / CELL) | 0; if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) return; const i = cy * GW + cx; heat[i] += a * Math.max(0, 1 - heat[i] / HMAX); }
function getHeat(x, y) { const cx = (x / CELL) | 0, cy = (y / CELL) | 0; if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) return 0; return heat[cy * GW + cx]; }
function heatRow(x0, x1, y, a) {
  const cy = (y / CELL) | 0; if (cy < 0 || cy >= GH) return;
  const c0 = Math.max(0, (x0 / CELL) | 0), c1 = Math.min(GW - 1, (x1 / CELL) | 0);
  for (let c = c0; c <= c1; c++) { const i = cy * GW + c; heat[i] += a * Math.max(0, 1 - heat[i] / HMAX); }
}
function coolAt(x, y, f) {
  const cx = (x / CELL) | 0, cy = (y / CELL) | 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = cx + i, Y = cy + j; if (X < 0 || Y < 0 || X >= GW || Y >= GH) continue; heat[Y * GW + X] *= f; }
}
function stepHeat() {
  const h = heat, n = heat2;
  for (let y = 0; y < GH; y++) {
    const last = y === GH - 1;
    for (let x = 0; x < GW; x++) {
      const i = y * GW + x;
      const b = last ? 0 : h[i + GW], bl = (last || x === 0) ? 0 : h[i + GW - 1], br = (last || x === GW - 1) ? 0 : h[i + GW + 1];
      const l = x ? h[i - 1] : 0, r = x < GW - 1 ? h[i + 1] : 0;
      let v = (h[i] * 0.47 + b * 0.31 + (bl + br) * 0.05 + (l + r) * 0.06) * 0.982;
      n[i] = v > 3 ? 3 : v;
    }
  }
  heat = n; heat2 = h;
}
function sampleEnv(o) {
  const T = o.T;
  if (T.sampleTop) { const cx = o.x + o.w / 2; return Math.max(getHeat(cx, o.y - 12), getHeat(cx, o.y - 3), getHeat(cx, o.y + 5)); }
  if (T.sampleBottom) return Math.max(getHeat(o.x + o.w / 2, o.y + o.h - 4), getHeat(o.x + o.w / 2, o.y + o.h - 14));
  const nx = clamp(Math.round(o.w / 14) + 1, 2, 10), ny = clamp(Math.round(o.h / 14) + 1, 2, 5);
  let mx = 0, sum = 0;
  for (let j = 0; j < ny; j++) {
    const y = o.y + 1 + j / (ny - 1) * (o.h - 2);
    for (let i = 0; i < nx; i++) { const v = getHeat(o.x + 1 + i / (nx - 1) * (o.w - 2), y); sum += v; if (v > mx) mx = v; }
  }
  return mx * 0.75 + sum / (nx * ny) * 0.25;
}

/* ===================== PARTICLES ===================== */
const P = { FLAME: 0, SMOKE: 1, SPARK: 2, EMBER: 3, STEAM: 4, WATER: 5, ASH: 6, FW: 7, BFLAME: 8, FLASH: 9 };
function addPart(k, x, y, vx, vy, life, size, c) {
  if (parts.length >= MAXP && k !== P.FW && k !== P.FLASH) return null;
  const p = { k, x, y, vx, vy, life, max: life, size, c: c || 0 }; parts.push(p); return p;
}
function budget() { return clamp(1.15 - parts.length / MAXP, 0.08, 1); }
function puff(x, y, n, dark) { for (let i = 0; i < n; i++) addPart(P.SMOKE, x + rand(-10, 10), y + rand(-6, 6), rand(-20, 20), rand(-30, -60), rand(1.5, 3), rand(10, 18), dark ? 1 : 0); }
function steam(x, y, n) { for (let i = 0; i < n; i++) addPart(P.STEAM, x + rand(-8, 8), y, rand(-20, 20), rand(-50, -90), rand(0.8, 1.6), rand(8, 14)); }
function float(x, y, str, color) { texts.push({ x, y, str, color: color || '#fff', life: 2.2, max: 2.2 }); }

function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt;
    if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
    switch (p.k) {
      case P.FLAME: case P.BFLAME:
        p.vx += rand(-1, 1) * 260 * dt; p.vy -= 80 * dt; p.x += p.vx * dt; p.y += p.vy * dt; break;
      case P.SMOKE: case P.STEAM:
        p.vx += rand(-1, 1) * 40 * dt; p.vy = lerp(p.vy, -45, dt); p.x += p.vx * dt; p.y += p.vy * dt; p.size += dt * (p.k === P.STEAM ? 14 : 18); break;
      case P.EMBER:
        p.vx += rand(-1, 1) * 220 * dt; p.vy -= 30 * dt; p.x += p.vx * dt; p.y += p.vy * dt; break;
      case P.SPARK:
        p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y > GROUND) { p.y = GROUND; p.vy *= -0.3; p.vx *= 0.5; }
        sparkHit(p); break;
      case P.WATER:
        p.vy += 1200 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y > GROUND) p.life = 0; else waterHit(p);
        coolAt(p.x, p.y, 0.93); break;
      case P.ASH:
        p.vy = lerp(p.vy, 40, dt * 2); p.vx += rand(-1, 1) * 60 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y > GROUND) { p.y = GROUND; p.vy = 0; p.vx = 0; } break;
      case P.FW:
        p.vx *= 0.985; p.vy = p.vy * 0.985 + 170 * dt; p.x += p.vx * dt; p.y += p.vy * dt; break;
    }
  }
}
function hitObj(x, y, includeStatic) {
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i];
    if (!o.alive || o.flying || o.T.invisible || (!includeStatic && o.T.static)) continue;
    if (x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h) return o;
  }
  return null;
}
function sparkHit(p) {
  const o = hitObj(p.x, p.y, false); if (!o) return;
  const T = o.T;
  if (T.sparkCatch) o.temp += 0.035;
  else if (T.rocket || T.fountain) o.temp += 0.12;
  else o.temp += 0.012;
  p.life = 0;
}
function waterHit(p) {
  const o = hitObj(p.x, p.y, true); if (!o) return;
  p.life = 0;
  if (o.T.burner) { if (Math.random() < 0.3) steam(p.x, o.y, 1); Sound.sizzle(); return; }
  if (o.T.static) { if (o.temp > 0.4) { steam(p.x, p.y, 1); o.temp -= 0.01; } return; }
  wet(o);
}
function wet(o) {
  const T = o.T;
  if (o.burning) {
    steam(o.x + o.w / 2, o.y, 1); Sound.sizzle();
    if (T.candle || T.rocket || T.fountain) extinguish(o);
    else { o.intensity -= 0.1; if (o.intensity < 0.1) extinguish(o); }
  } else if (o.temp > 0.4) { steam(o.x + o.w / 2, o.y, 1); Sound.sizzle(); }
  o.temp = Math.max(0, o.temp - 0.06);
  if (T.ignite != null && !T.candle) o.moisture = Math.min(0.4, o.moisture + 0.005);
}

/* ===================== OBJECT SIMULATION ===================== */
function ignite(o, quiet) {
  if (o.burning) return;
  o.burning = true; o.intensity = Math.max(o.intensity, 0.15); o.blowT = 0;
  if (!quiet) { const sz = Math.sqrt(o.w * o.h); if (sz > 45) Sound.whoosh(Math.min(1, sz / 110)); else Sound.crackle(1.2); }
  markTest(o, 'burns');
}
function extinguish(o) {
  if (!o.burning) return;
  o.burning = false; o.intensity = 0; o.temp = Math.min(o.temp, 0.12);
  puff(o.x + o.w / 2, o.T.candle ? o.y - 6 : o.y, o.T.candle ? 3 : 6, o.T.darkSmoke);
  Sound.out();
}
function kill(o) { o.alive = false; anyDead = true; if (held === o) held = null; }

function updateObj(o, dt) {
  const T = o.T;
  if (T.invisible || !o.alive) return;
  if (o.flying) { rocketFlight(o, dt); return; }
  const env = sampleEnv(o); o.env = env;
  const k = T.conduct;
  o.temp += (env - o.temp) * Math.min(1, (env > o.temp ? k : k * 0.35) * dt);
  if (env > 0.45) o.heatTime += dt;
  if (o.moisture > 0) {
    o.temp = Math.min(o.temp, 0.22);
    if (env > 0.25) { o.moisture -= (env - 0.2) * dt * 0.3; if (Math.random() < 0.2) steam(o.x + rand(0, o.w), o.y, 1); }
  }
  if (T.burner) burnerTick(o, dt);
  if (T.melts) meltTick(o, dt);
  if (T.kernel && o.temp > o.popAt) popKernel(o);
  if (T.balloon && o.temp > 0.35) burstBalloon(o);
  if (T.marsh) marshTick(o, dt);
  if (T.bakes && o.temp > 0.55) o.char = Math.min(0.85, o.char + (o.temp - 0.55) * dt * 0.12);
  if (T.blowOut && o.burning && !o.blown) o.blowT = Math.max(0, o.blowT - dt);
  if (!o.burning && T.ignite != null && o.fuel > 0 && o.moisture <= 0 && o.temp >= T.ignite) ignite(o);
  if (o.burning && o.alive) {
    if (T.candle) candleTick(o, dt);
    else if (T.rocket) fuseTick(o, dt);
    else if (T.fountain) fountainTick(o, dt);
    else burnTick(o, dt);
  }
  if (level && level.showTests && !T.static) testTick(o);
}

function burnTick(o, dt) {
  const T = o.T, bl = o.blown;
  const target = bl ? 1.7 : 1;
  o.intensity += (target - o.intensity) * Math.min(1, T.spread * dt * (bl ? 2 : 1));
  o.temp = Math.max(o.temp, T.burnTemp * Math.min(1, o.intensity + 0.3));
  o.fuel -= o.intensity * dt;
  const hA = T.heat * o.intensity * TUNE.heat;
  const sf = Math.sqrt(o.w * o.h) / 30;
  // the flames reach up above the object: heat the whole flame zone
  const rows = T.flame >= 0.5 ? 2 + Math.round(sf * Math.min(1.3, o.intensity)) : 1;
  for (let r = 0; r < rows; r++) heatRow(o.x + 2, o.x + o.w - 2, o.y - r * CELL, hA * (1 - r / (rows + 1)));
  heatRow(o.x + 2, o.x + o.w - 2, o.y + o.h * 0.5, hA * 0.5);
  const side = hA * TUNE.side, my = o.y + o.h * 0.5;
  addHeat(o.x - 6, my, side); addHeat(o.x + o.w + 6, my, side);
  addHeat(o.x - 6, o.y, side); addHeat(o.x + o.w + 6, o.y, side);
  // flames
  if (T.flame) {
    let n = o.intensity * T.flame * (0.6 + sf * 0.8) * budget();
    while (n > 0) {
      if (n < 1 && Math.random() > n) break; n--;
      const px = o.x + rand(.06, .94) * o.w, py = o.y + o.h * Math.pow(Math.random(), 2) * 0.7;
      addPart(P.FLAME, px, py, rand(-20, 20), -rand(90, 160) * (0.7 + 0.3 * Math.min(1, o.intensity)), rand(.45, .9) * (0.75 + sf * 0.12), (8 + sf * 4.5) * rand(.7, 1.3) * (0.6 + 0.4 * Math.min(1.3, o.intensity)));
    }
  }
  if (Math.random() < T.smoke * 0.18 * o.intensity * Math.max(0.5, sf)) {
    addPart(P.SMOKE, o.x + rand(.2, .8) * o.w, o.y - 25 - sf * 18, rand(-10, 10), rand(-40, -70), rand(2.5, 4.5), 16 + sf * 8, T.darkSmoke ? 1 : 0);
  }
  if (Math.random() < (0.03 + (T.ember ? 0.06 : 0) + (bl ? 0.25 : 0)) * o.intensity * Math.max(0.6, sf)) {
    addPart(P.EMBER, o.x + rand(0, o.w), o.y + rand(0, o.h * 0.5), rand(-30, 30), rand(-60, -140), rand(1, 2.5), 3);
  }
  if (bl && Math.random() < 0.15 * sf) addPart(P.SPARK, o.x + rand(0, o.w), o.y, rand(-140, 140), rand(-250, -80), rand(.4, .8), 2);
  // char & shrink
  const f = clamp(o.fuel / o.maxFuel, 0, 1);
  o.char = Math.max(o.char, Math.min(1, (1 - f) * 1.6 + 0.12));
  applyShrink(o, f);
  if (o.fuel <= 0) burnout(o);
}
function applyShrink(o, f) {
  const T = o.T; let sx = 1, sy = 1;
  if (T.shrink === 'all') { const s = 0.3 + 0.7 * f; sx = s; sy = s; }
  else if (T.shrink === 'late') { const s = f > 0.4 ? 1 : 0.3 + 0.7 * (f / 0.4); sx = Math.min(1, s + 0.15); sy = s; }
  else if (T.shrink === 'vert') sy = 0.3 + 0.7 * f;
  else return;
  const nw = o.bw * sx, nh = o.bh * sy;
  if (Math.abs(nw - o.w) > 0.3 || Math.abs(nh - o.h) > 0.3) { o.x += (o.w - nw) / 2; o.y += o.h - nh; o.w = nw; o.h = nh; }
}
function burnout(o) {
  kill(o);
  const sf = Math.sqrt(o.w * o.h);
  for (let i = 0; i < sf / 4; i++) addPart(P.ASH, o.x + rand(0, o.w), o.y + rand(0, o.h), rand(-30, 30), rand(-60, 0), rand(2, 5), 3);
  puff(o.x + o.w / 2, o.y, 3, o.T.darkSmoke);
  if (o.T.remains === 'charcoal') {
    const c = spawn('charcoal', o.x + o.w / 2, o.y + o.h, { w: o.w * 0.92, h: Math.max(12, o.h * 0.62) });
    c.burning = true; c.intensity = 0.7; c.temp = 1.1; c.vx = o.vx; c.vy = o.vy;
  }
}
function candleTick(o, dt) {
  o.intensity = 1; o.temp = 1.1; o.fuel -= dt;
  const cx = o.x + o.w / 2, s = o.T.heat;
  addHeat(cx, o.y - 8, s); addHeat(cx, o.y - 18, s * 0.6);
  if (Math.random() < 0.15) addPart(P.FLAME, cx + rand(-1, 1), o.y - 10, rand(-5, 5), rand(-50, -80), rand(.2, .35), 5);
  if (o.blown) { o.blowT += dt; if (o.blowT > 0.3) { extinguish(o); o.blowT = 0; return; } }
  applyShrink(o, clamp(o.fuel / o.maxFuel, 0, 1));
  if (o.fuel <= 0) { extinguish(o); o.fuel = 0; }
}
function fuseTick(o, dt) {
  o.fuel -= dt; o.temp = 1;
  const fx = o.x + o.w / 2, fy = o.y + o.h - 4 - (1 - o.fuel / o.maxFuel) * 12;
  for (let i = 0; i < 2; i++) addPart(P.SPARK, fx, fy, rand(-90, 90), rand(-160, -30), rand(.15, .4), 2);
  addHeat(fx, fy, 0.05);
  if (o.fuel <= 0) {
    o.burning = false; o.flying = true; o.vy = -rand(600, 760); o.vx = rand(-70, 70); o.flyT = rand(0.9, 1.3);
    if (held === o) { held.held = false; held = null; }
    o.held = false; Sound.whistle(); Sound.whoosh(0.6); stats.launched++;
  }
}
function rocketFlight(o, dt) {
  o.x += o.vx * dt; o.y += o.vy * dt; o.vy += 60 * dt; o.flyT -= dt;
  const bx = o.x + o.w / 2, by = o.y + o.h;
  for (let i = 0; i < 3; i++) addPart(P.SPARK, bx + rand(-3, 3), by, rand(-50, 50), rand(50, 200), rand(.2, .5), 2);
  addPart(P.FLAME, bx, by - 6, rand(-10, 10), rand(40, 120), rand(.15, .3), 9);
  if (o.flyT <= 0 || o.y < 30) explode(o);
}
function explode(o) {
  kill(o);
  const x = o.x + o.w / 2, y = o.y + o.h / 2;
  const ci = o.colorIdx != null ? o.colorIdx : (Math.random() * FW_COLORS.length) | 0;
  const multi = Math.random() < 0.3, ring = Math.random() < 0.35;
  for (let i = 0; i < 150; i++) {
    const a = Math.random() * Math.PI * 2, s = ring ? rand(260, 290) : Math.sqrt(Math.random()) * 330;
    addPart(P.FW, x, y, Math.cos(a) * s, Math.sin(a) * s, rand(1.2, 2.1), rand(3, 5), multi ? (Math.random() * FW_COLORS.length) | 0 : ci);
  }
  addPart(P.FLASH, x, y, 0, 0, 0.35, 260);
  Sound.boom();
}
function fountainTick(o, dt) {
  o.fuel -= dt; o.temp = 1;
  const fx = o.x + o.w / 2, fy = o.y + 4;
  for (let i = 0; i < 6; i++) { const p = addPart(P.SPARK, fx + rand(-3, 3), fy, rand(-130, 130), rand(-700, -380), rand(.7, 1.3), 2); if (p) p.c = 1 + ((Math.random() * 3) | 0); }
  if (o.fuel <= 0) { kill(o); puff(fx, o.y, 6); }
}
function burnerTick(o) {
  heatRow(o.x + 12, o.x + o.w - 12, o.y - 4, 0.33);
  heatRow(o.x + 12, o.x + o.w - 12, o.y - 14, 0.12);
  let n = 2.4 * budget();
  while (n > 0) {
    if (n < 1 && Math.random() > n) break; n--;
    addPart(P.FLAME, o.x + rand(.1, .9) * o.w, o.y - 2, rand(-15, 15), -rand(100, 170), rand(.5, .9), rand(14, 22));
  }
  if (Math.random() < 0.5) addPart(P.BFLAME, o.x + rand(.1, .9) * o.w, o.y, rand(-5, 5), -rand(40, 70), rand(.12, .2), rand(6, 10));
}
function meltTick(o, dt) {
  if (o.env < 0.1 && o.temp < 0.12) return;
  const r = Math.max(o.env - 0.05, o.temp - 0.1) * dt * 0.35;
  if (r <= 0) return;
  o.melt -= r; o.temp = Math.min(o.temp, 0.1);
  coolAt(o.x + o.w / 2, o.y + o.h / 2, 0.97);
  if (Math.random() < 0.3) addPart(P.WATER, o.x + rand(0, o.w), o.y + o.h - 2, rand(-30, 30), 20, 2, 3);
  if (o.env > 0.4 && Math.random() < 0.2) { steam(o.x + o.w / 2, o.y, 1); Sound.sizzle(); }
  markTest(o, 'melts');
  if (o.melt < 0.15) { kill(o); steam(o.x + o.w / 2, o.y, 4); return; }
  const s = Math.sqrt(o.melt), nw = o.bw * s, nh = o.bh * s;
  o.x += (o.w - nw) / 2; o.y += o.h - nh; o.w = nw; o.h = nh;
}
function popKernel(o) {
  const T = TYPES.popcorn, cx = o.x + o.w / 2, b = o.y + o.h;
  o.key = 'popcorn'; o.T = T; o.w = o.bw = T.w; o.h = o.bh = T.h; o.x = cx - T.w / 2; o.y = b - T.h;
  o.fuel = o.maxFuel = T.fuel; o.spr = getSprite('popcorn', T.w, T.h);
  o.vy = -rand(380, 700); o.vx = rand(-180, 180);
  stats.popped++; Sound.pop(); steam(cx, b - 10, 1);
  markTest(o, 'pops');
}
function burstBalloon(o) {
  kill(o); const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  for (let i = 0; i < 90; i++) { const a = rand(0, Math.PI * 2), s = rand(100, 420); addPart(P.WATER, cx, cy, Math.cos(a) * s, Math.sin(a) * s - 150, 2, rand(3, 5)); }
  Sound.splash(); markTest(o, 'splash');
}
function marshTick(o, dt) {
  if (o.burning) return;
  o.toast += Math.max(0, o.temp - 0.22) * dt * 0.25;
  if (o.toast > 1.05 && o.temp > 0.5) { ignite(o); o.char = 0.6; }
}

/* ---- "Burn or not?" testing ---- */
const TEST_LABEL = { burns: '🔥 Burns!', nope: "🛡️ Won't burn!", melts: '💧 Melts!', pops: '🍿 Pops!', splash: '💦 Splash!' };
function markTest(o, res) {
  if (!level || !level.showTests || o.T.static) return;
  const key = o.key === 'popcorn' && res === 'pops' ? 'kernel' : o.key;
  if (stats.tested[key]) return;
  stats.tested[key] = res;
  float(o.x + o.w / 2, o.y - 20, `${TYPES[key].name}: ${TEST_LABEL[res]}`, res === 'burns' ? '#ffb060' : '#9cf');
  updateTestsUI();
}
function testTick(o) {
  const T = o.T;
  if (T.ignite == null && !T.melts && !T.kernel && !T.balloon && !T.marsh && o.heatTime > 3) markTest(o, 'nope');
}

/* ===================== PHYSICS ===================== */
function movable(o) { return !(o.T.static || o.held); }
function conductPair(a, b, dt) {
  if (a.T.invisible || b.T.invisible) return;
  const d = b.temp - a.temp; if (Math.abs(d) < 0.02) return;
  const k = 0.5 * dt * (a.T.metal || b.T.metal ? 4 : 1); // metal passes heat on fast
  a.temp += d * k * Math.min(a.T.conduct, 2) * 0.5;
  b.temp -= d * k * Math.min(b.T.conduct, 2) * 0.5;
}
function physics(dt) {
  const objs = objects;
  for (const o of objs) {
    if (!o.alive || o.T.static || o.held || o.flying || o.T.float) continue;
    o.vy += GRAV * dt; if (o.vy > 1800) o.vy = 1800;
    o.x += o.vx * dt; o.y += o.vy * dt; o.grounded = false;
    if (o.y + o.h > GROUND) { o.y = GROUND - o.h; if (o.vy > 300) o.vy *= -0.25; else o.vy = 0; o.vx *= 0.8; o.grounded = true; if (o.T.balloon && o.lastVy > 1100) burstBalloon(o); }
    if (o.x < 0) { o.x = 0; o.vx = Math.abs(o.vx) * 0.3; }
    if (o.x + o.w > W) { o.x = W - o.w; o.vx = -Math.abs(o.vx) * 0.3; }
    o.lastVy = o.vy;
  }
  const n = objs.length;
  for (let it = 0; it < 4; it++) {
    for (let i = 0; i < n; i++) {
      const a = objs[i]; if (a.flying || a.T.float || !a.alive) continue;
      for (let j = i + 1; j < n; j++) {
        const b = objs[j]; if (b.flying || b.T.float || !b.alive) continue;
        const aM = movable(a), bM = movable(b); if (!aM && !bM) continue;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x); if (ox <= -2) continue;
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); if (oy <= -2) continue;
        if (it === 0) conductPair(a, b, dt);
        if (ox <= 0 || oy <= 0) continue;
        if (oy < ox) {
          let up, lo; if (a.y + a.h / 2 < b.y + b.h / 2) { up = a; lo = b; } else { up = b; lo = a; }
          if (!movable(up) && movable(lo) && lo.y + lo.h / 2 < up.y + up.h) {
            // stuck inside something solid: pop it out on top
            lo.y = up.y - lo.h; if (lo.vy > 0) lo.vy = 0;
          } else if (movable(up)) { up.y -= oy; if (up.vy > 0) up.vy = 0; up.vx *= 0.9; up.grounded = true; }
          else { lo.y += oy; if (lo.vy < 0) lo.vy = 0; }
        } else {
          let l, r; if (a.x + a.w / 2 < b.x + b.w / 2) { l = a; r = b; } else { l = b; r = a; }
          const lM = movable(l), rM = movable(r);
          if (!lM) r.x += ox; else if (!rM) l.x -= ox; else { l.x -= ox / 2; r.x += ox / 2; }
          const avg = (l.vx + r.vx) / 2;
          if (lM) l.vx = Math.min(l.vx, avg) * 0.8;
          if (rM) r.vx = Math.max(r.vx, avg) * 0.8;
        }
      }
    }
  }
  for (const o of objs) if (!o.T.static && !o.flying && !o.T.float && o.y + o.h > GROUND) o.y = GROUND - o.h;
}

/* ===================== TOOLS ===================== */
const TOOLDEF = {
  hand: { name: 'Hand', emoji: '✋', off: [0, 0] },
  match: { name: 'Match', off: [-30, -72] },
  lighter: { name: 'Lighter', off: [0, -58] },
  flint: { name: 'Flint', off: [0, -48] },
  torch: { name: 'Torch', off: [0, -80] },
  blow: { name: 'Blow', emoji: '💨', off: [-36, -18] },
  water: { name: 'Water', off: [-44, -34] },
  lens: { name: 'Lens', emoji: '🔍', off: [-62, -26] }
};
const MB = { x: 24, y: 556, w: 136, h: 64 }; // matchbox
const MATCH_LIFE = 30;
const tool = { kind: 'hand', x: 250, y: 450, lit: false, burnt: false, life: 0, focus: 0, active: false, size: 1 };
const ptr = { down: false, id: null, x: 0, y: 0, fx: 0, fy: 0, vx: 0, vy: 0 };
let held = null, grabDX = 0, grabDY = 0, frameSpeed = 0;

function resetTool() {
  tool.lit = false; tool.burnt = false; tool.life = 0; tool.focus = 0; tool.active = false;
  if (tool.kind === 'match') { tool.x = MB.x + MB.w / 2 + 20; tool.y = MB.y - 80; }
  else { tool.x = 300; tool.y = 430; }
}
function inStriker(x, y) { return x > MB.x - 8 && x < MB.x + MB.w + 8 && y > MB.y + 14 && y < MB.y + 40; }
function flameAt(x, y, amt, size) {
  addHeat(x, y - 6, amt); addHeat(x, y - 16, amt * 0.6); addHeat(x, y + 3, amt * 0.5);
  addHeat(x - 9, y - 8, amt * 0.5); addHeat(x + 9, y - 8, amt * 0.5);
  if (Math.random() < 0.45 * size) addPart(P.FLAME, x + rand(-2, 2), y - 10, rand(-8, 8), rand(-60, -90), rand(.25, .45), 7 * size);
}
function updateTool(dt) {
  const k = tool.kind;
  if (k === 'match') {
    if (tool.burnt) return;
    if (!tool.lit) {
      if (ptr.down && inStriker(tool.x, tool.y) && frameSpeed > 300) {
        Sound.scrape();
        if (Math.random() < 0.06) { addPart(P.SPARK, tool.x, tool.y, rand(-100, 100), rand(-100, 0), .3, 2); }
        if (Math.random() < 0.1) { tool.lit = true; tool.life = 0; Sound.strike(); for (let i = 0; i < 10; i++) addPart(P.FLAME, tool.x, tool.y - 6, rand(-60, 60), rand(-140, -20), rand(.2, .4), 9); }
      } else if (Math.max(getHeat(tool.x, tool.y - 4), getHeat(tool.x, tool.y + 4)) > 0.22) { tool.lit = true; tool.life = 0.5; Sound.crackle(1.3); }
    } else {
      tool.life += dt;
      const fl = tool.life < 0.4 ? 1.6 : tool.life > MATCH_LIFE - 5 ? Math.max(0.25, (MATCH_LIFE - tool.life) / 5) : 1;
      tool.size = fl;
      flameAt(tool.x, tool.y, 0.4 * Math.min(1.3, fl), fl);
      if (tool.life > MATCH_LIFE) { tool.lit = false; tool.burnt = true; puff(tool.x, tool.y - 8, 3); }
    }
  } else if (k === 'lighter') {
    if (tool.active) { tool.size = 1.15; flameAt(tool.x, tool.y, 0.5, 1.2); }
  } else if (k === 'torch') {
    if (tool.active) {
      for (let i = 0; i < 7; i++) { const y = tool.y - 8 - i * 10; addHeat(tool.x, y, 0.7); addHeat(tool.x - 10, y, 0.3); addHeat(tool.x + 10, y, 0.3); }
      for (let i = 0; i < 3; i++) addPart(P.BFLAME, tool.x + rand(-3, 3), tool.y - 6, rand(-25, 25), -rand(380, 480), rand(.12, .2), rand(10, 16));
      if (Math.random() < 0.5) addPart(P.FLAME, tool.x + rand(-6, 6), tool.y - 70, rand(-30, 30), -rand(150, 250), rand(.2, .35), 12);
    }
  } else if (k === 'flint') {
    if (tool.active && frameSpeed > 220) {
      let n = Math.min(4, frameSpeed / 380);
      while (n > 0) {
        if (n < 1 && Math.random() > n) break; n--;
        addPart(P.SPARK, tool.x + rand(-14, 14), tool.y + rand(-3, 3), rand(-150, 150) + ptr.vx * 0.12, rand(-120, 80) + ptr.vy * 0.1, rand(.4, .8), 2);
      }
      Sound.scrape();
    }
  } else if (k === 'blow') {
    if (tool.active) blowTick(dt);
  } else if (k === 'water') {
    if (tool.active) for (let i = 0; i < 3; i++) addPart(P.WATER, tool.x + rand(-5, 5), tool.y + rand(0, 6), rand(-50, 50) + ptr.vx * 0.15, rand(120, 260), 2, rand(3, 5));
  } else if (k === 'lens') {
    if (tool.active) {
      tool.focus = Math.min(1, tool.focus + dt * 0.5);
      if (frameSpeed > 300) tool.focus *= 0.9;
      addHeat(tool.x, tool.y, 0.06 + 0.34 * tool.focus);
      if (tool.focus > 0.6 && Math.random() < 0.1) puff(tool.x, tool.y - 4, 1);
    } else tool.focus = 0;
  }
  if (k !== 'match' && k !== 'hand' && (k === 'lighter' || k === 'torch')) tool.lit = tool.active;
}
function blowTick(dt) {
  const R = 190, tx = tool.x, ty = tool.y;
  for (const o of objects) {
    if (o.T.static || !o.alive) continue;
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    const d = Math.hypot(cx - tx, cy - ty);
    if (d < R + Math.max(o.w, o.h) / 2) {
      o.blown = true;
      if (!o.burning && o.T.sparkCatch && o.temp > o.T.ignite * 0.3) o.temp += 0.5 * dt;
      if (o.T.ember && o.temp > 0.3 && !o.burning) o.temp += 0.3 * dt;
    }
  }
  for (const p of parts) {
    if (p.k === P.WATER || p.k === P.FW) continue;
    const dx = p.x - tx, dy = p.y - ty, d = Math.hypot(dx, dy) + 1;
    if (d < R) { const f = (1 - d / R); p.vx += dx / d * 1300 * dt * f; p.vy += dy / d * 500 * dt * f; }
  }
}

/* ===================== INPUT ===================== */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let scale = 1, offX = 0, offY = 0, dpr = 1, paused = true;
function toWorld(e) { return { x: (e.clientX - offX) / scale, y: (e.clientY - offY) / scale }; }
function grab(p) {
  let best = null;
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i]; if (!o.alive || o.T.static || o.T.invisible || o.flying) continue;
    const pad = o.w < 30 || o.h < 30 ? 16 : 8;
    if (p.x >= o.x - pad && p.x <= o.x + o.w + pad && p.y >= o.y - pad && p.y <= o.y + o.h + pad) { best = o; break; }
  }
  if (!best) return;
  held = best; best.held = true; grabDX = p.x - best.x; grabDY = p.y - best.y; best.vx = best.vy = 0;
}
canvas.addEventListener('pointerdown', e => {
  e.preventDefault(); Sound.init();
  if (paused || ptr.down) return;
  const p = toWorld(e);
  ptr.down = true; ptr.id = e.pointerId; ptr.x = ptr.fx = p.x; ptr.y = ptr.fy = p.y; ptr.vx = ptr.vy = 0;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { }
  if (tool.kind === 'hand') grab(p);
  else {
    tool.active = true;
    if (tool.kind === 'match' && tool.burnt) { tool.burnt = false; tool.lit = false; tool.life = 0; }
    const off = TOOLDEF[tool.kind].off; tool.x = p.x + off[0]; tool.y = p.y + off[1];
    if (tool.kind === 'lighter') Sound.click();
  }
});
window.addEventListener('pointermove', e => {
  if (!ptr.down || e.pointerId !== ptr.id) return;
  const p = toWorld(e); ptr.x = p.x; ptr.y = p.y;
});
function endPointer(e) {
  if (!ptr.down || e.pointerId !== ptr.id) return;
  ptr.down = false; tool.active = false;
  if (held) {
    held.held = false;
    if (held.T.float) { held.vx = held.vy = 0; }
    else { held.vx = clamp(ptr.vx, -1300, 1300); held.vy = clamp(ptr.vy, -1300, 1300); }
    held = null;
  }
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);
document.addEventListener('touchend', () => Sound.init(), { passive: true });
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('touchmove', e => { if (!e.target.closest('#drawer,.screen')) e.preventDefault(); }, { passive: false });

/* ===================== STEP ===================== */
function step(dt) {
  simTime += dt;
  if (held && held.alive) {
    held.x = clamp(ptr.x - grabDX, 0, W - held.w);
    held.y = clamp(ptr.y - grabDY, -150, GROUND - held.h);
  }
  if (ptr.down && tool.kind !== 'hand') { const off = TOOLDEF[tool.kind].off; tool.x = ptr.x + off[0]; tool.y = ptr.y + off[1]; }
  updateTool(dt);
  stepHeat();
  for (let i = 0; i < objects.length; i++) updateObj(objects[i], dt);
  for (const o of objects) o.blown = false;
  physics(dt);
  updateParts(dt);
  if (anyDead) { objects = objects.filter(o => o.alive); anyDead = false; }
  for (let i = texts.length - 1; i >= 0; i--) { const t = texts[i]; t.life -= dt; t.y -= 22 * dt; if (t.life <= 0) texts.splice(i, 1); }
  // fire power
  let pw = 0;
  for (const o of objects) if (o.burning && !o.T.candle && !o.T.rocket && !o.T.fountain) pw += o.intensity * o.T.heat * Math.sqrt(o.w * o.h) / 12;
  stats.power = lerp(stats.power, pw, 0.05); stats.maxPower = Math.max(stats.maxPower, stats.power);
  checkGoal();
}

/* ===================== RENDER ===================== */
let bgCanvas = null, bgTop = '#000', bgBottom = '#000', bgKind = '';
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = window.innerWidth, ch = window.innerHeight;
  canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
  scale = Math.min(cw / W, ch / H);
  offX = (cw - W * scale) / 2;
  // keep the ground just above the toolbar; extra space goes to the sky
  offY = clamp(ch - H * scale - Math.max(0, 112 - (H - GROUND) * scale), 0, Math.max(0, ch - H * scale));
  if (bgKind) paintBg(bgKind);
}
window.addEventListener('resize', resize);

function teardrop(x, y, s, fl) {
  const h = s * (1 + fl * 0.12), wd = s * 0.36;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.35; ctx.drawImage(GLOW_S, x - s * 2.2, y - s * 2.6, s * 4.4, s * 4.4); ctx.globalAlpha = 1;
  const g = ctx.createRadialGradient(x, y - h * 0.3, 1, x, y - h * 0.35, h * 0.75);
  g.addColorStop(0, 'rgba(255,252,230,1)'); g.addColorStop(0.35, 'rgba(255,205,90,.95)'); g.addColorStop(0.8, 'rgba(255,110,10,.6)'); g.addColorStop(1, 'rgba(255,60,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x + fl * 2, y - h);
  ctx.bezierCurveTo(x + wd * 1.3, y - h * 0.45, x + wd, y, x, y);
  ctx.bezierCurveTo(x - wd, y, x - wd * 1.3, y - h * 0.45, x + fl * 2, y - h); ctx.fill();
  ctx.fillStyle = 'rgba(70,110,255,.55)'; ctx.beginPath(); ctx.ellipse(x, y - s * 0.12, wd * 0.5, s * 0.14, 0, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}
const MARSH_STOPS = [[0, [255, 253, 245]], [0.45, [240, 190, 105]], [0.8, [160, 96, 42]], [1.1, [40, 26, 16]]];
function marshColor(t) {
  for (let i = 1; i < MARSH_STOPS.length; i++) {
    if (t <= MARSH_STOPS[i][0] || i === MARSH_STOPS.length - 1) {
      const a = MARSH_STOPS[i - 1], b = MARSH_STOPS[i], f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
      return `rgb(${a[1].map((v, k) => Math.round(lerp(v, b[1][k], f))).join(',')})`;
    }
  }
}
function drawObj(o) {
  const T = o.T; if (T.invisible) return;
  if (T.marsh) {
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 120, cy + 200); ctx.stroke();
    rr(ctx, o.x, o.y, o.w, o.h, 9); ctx.fillStyle = marshColor(o.toast); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(o.x + 5, o.y + 4, o.w * 0.35, 4);
    return;
  }
  if (T.panHandle) {
    ctx.strokeStyle = '#26282c'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(o.x + o.w - 4, o.y + 8); ctx.lineTo(o.x + o.w + 110, o.y - 16); ctx.stroke();
    ctx.strokeStyle = '#555a60'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(o.x + o.w, o.y + 2); ctx.lineTo(o.x + o.w + 30, o.y - 26); ctx.moveTo(o.x + o.w, o.y + 2); ctx.lineTo(o.x + o.w + 30, o.y + o.h); ctx.stroke();
    ctx.strokeStyle = '#43474d'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(o.x + 2, o.y + 2); ctx.lineTo(o.x - 14, o.y - 22); ctx.moveTo(o.x + o.w - 2, o.y + 2); ctx.lineTo(o.x + o.w + 14, o.y - 22); ctx.stroke();
  }
  if (o.held) { ctx.save(); ctx.shadowColor = 'rgba(255,220,120,.9)'; ctx.shadowBlur = 16; }
  ctx.drawImage(o.spr.img, o.x, o.y, o.w, o.h);
  if (o.held) ctx.restore();
  if (o.char > 0.01) { ctx.globalAlpha = Math.min(1, o.char); ctx.drawImage(o.spr.char, o.x, o.y, o.w, o.h); ctx.globalAlpha = 1; }
  if (o.moisture > 0.05) { ctx.globalAlpha = Math.min(0.5, o.moisture); ctx.fillStyle = '#2a5a9a'; ctx.globalCompositeOperation = 'multiply'; ctx.fillRect(o.x, o.y, o.w, o.h); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
}
function drawLights() {
  ctx.globalCompositeOperation = 'lighter';
  for (const o of objects) {
    const T = o.T;
    if (o.burning && !T.candle && !T.rocket && !T.fountain) {
      const sf = Math.sqrt(o.w * o.h) / 30, fl = 0.85 + Math.sin(simTime * 23 + o.id) * 0.08 + Math.random() * 0.07;
      const r = (110 + sf * 90) * fl;
      ctx.globalAlpha = Math.min(0.5, 0.2 * o.intensity);
      ctx.drawImage(GLOW_S, o.x + o.w / 2 - r, o.y + o.h / 2 - r * 1.1, r * 2, r * 2);
      // glowing embers on the object
      ctx.globalAlpha = clamp((T.ember ? 0.8 : 0.45) * Math.min(1, o.intensity) * fl * (0.4 + o.char), 0, 0.9);
      ctx.drawImage(REDGLOW_S, o.x - o.w * 0.15, o.y - o.h * 0.25, o.w * 1.3, o.h * 1.5);
    }
    if (T.metal && o.temp > 0.55) {
      ctx.globalAlpha = clamp((o.temp - 0.55) * 1.4, 0, 0.85);
      ctx.drawImage(REDGLOW_S, o.x - o.w * 0.1, o.y - o.h * 0.3, o.w * 1.2, o.h * 1.6);
    }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  for (const o of objects) if (o.T.candle && o.burning) {
    const fl = Math.sin(simTime * 17 + o.id) * 0.6 + rand(-0.3, 0.3);
    const s = o.T.key === 'candle' ? 30 : 20, sc = o.blowT > 0 ? Math.max(0.3, 1 - o.blowT * 2.5) : 1;
    teardrop(o.x + o.w / 2 + (o.blowT > 0 ? -4 : 0), o.y + 3, s * sc, fl);
  }
}
function drawParts() {
  // smoke & steam
  for (const p of parts) {
    if (p.k !== P.SMOKE && p.k !== P.STEAM) continue;
    const t = 1 - p.life / p.max, a = (p.k === P.STEAM ? 0.4 : (p.c ? 0.45 : 0.28)) * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05));
    ctx.globalAlpha = Math.max(0, a); const s = p.size;
    ctx.drawImage(p.k === P.STEAM ? STEAM_S : p.c ? SMOKE_D : SMOKE_S, p.x - s, p.y - s, s * 2, s * 2);
  }
  ctx.globalAlpha = 1;
  let nFlame = 0; for (const p of parts) if (p.k === P.FLAME) nFlame++;
  const dens = clamp(1.25 - nFlame / 1400, 0.4, 1); // big fires: less alpha so they stay orange, not white
  ctx.globalCompositeOperation = 'lighter';
  for (const p of parts) {
    const t = 1 - p.life / p.max;
    switch (p.k) {
      case P.FLAME: {
        const idx = t < .07 ? 0 : t < .25 ? 1 : t < .5 ? 2 : t < .78 ? 3 : 4;
        const s = p.size * (1 - t * 0.55); ctx.globalAlpha = Math.min(1, (1 - t) * 1.6) * 0.42 * dens;
        ctx.drawImage(FLAME_S[idx], p.x - s, p.y - s, s * 2, s * 2); break;
      }
      case P.BFLAME: {
        const s = p.size * (1 - t * 0.4); ctx.globalAlpha = (1 - t) * 0.7;
        ctx.drawImage(BLUE_S[t < 0.4 ? 0 : 1], p.x - s, p.y - s, s * 2, s * 2); break;
      }
      case P.EMBER: {
        ctx.globalAlpha = (1 - t) * (0.6 + Math.random() * 0.4); ctx.drawImage(FLAME_S[2], p.x - 4, p.y - 4, 8, 8); break;
      }
      case P.SPARK: {
        const img = p.c ? FW_S[[3, 6, 5][p.c - 1] ?? 3] : FLAME_S[0];
        ctx.globalAlpha = Math.min(1, (1 - t) * 2); ctx.drawImage(img, p.x - 4, p.y - 4, 8, 8);
        ctx.globalAlpha *= 0.6; ctx.drawImage(img, p.x - p.vx * 0.02 - 3, p.y - p.vy * 0.02 - 3, 6, 6); break;
      }
      case P.FW: {
        ctx.globalAlpha = Math.min(1, (1 - t) * 1.6) * (Math.random() < 0.1 && t > 0.6 ? 0.2 : 1);
        const s = p.size * 2; ctx.drawImage(FW_S[p.c], p.x - s, p.y - s, s * 2, s * 2); break;
      }
      case P.FLASH: {
        ctx.globalAlpha = (1 - t) * 0.45; const s = p.size; ctx.drawImage(GLOW_S, p.x - s, p.y - s, s * 2, s * 2); break;
      }
    }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(110,170,255,.85)';
  for (const p of parts) if (p.k === P.WATER) ctx.fillRect(p.x - p.size / 2, p.y - p.size, p.size, p.size * 1.6);
  ctx.fillStyle = 'rgba(120,115,110,.8)';
  for (const p of parts) if (p.k === P.ASH) { ctx.globalAlpha = Math.min(1, p.life); ctx.fillRect(p.x, p.y, p.size, p.size); }
  ctx.globalAlpha = 1;
}
function drawMatchbox() {
  ctx.fillStyle = '#5a3a20'; ctx.fillRect(MB.x - 10, MB.y + MB.h, MB.w + 20, 10);
  ctx.fillStyle = '#3a2412'; ctx.fillRect(MB.x + 6, MB.y + MB.h + 10, 8, 20); ctx.fillRect(MB.x + MB.w - 14, MB.y + MB.h + 10, 8, 20);
  rr(ctx, MB.x, MB.y, MB.w, MB.h, 6); ctx.fillStyle = '#d83a2a'; ctx.fill();
  ctx.fillStyle = '#f6d24a'; ctx.fillRect(MB.x + 8, MB.y + 44, MB.w - 16, 14);
  ctx.fillStyle = '#5a2a18'; ctx.fillRect(MB.x, MB.y + 16, MB.w, 22);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 40; i++) ctx.fillRect(MB.x + (i * 37) % MB.w, MB.y + 18 + (i * 13) % 18, 2, 2);
  ctx.fillStyle = '#7a1a10'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('MATCHES', MB.x + MB.w / 2, MB.y + 55);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.fillText('↔ STRIKE HERE ↔', MB.x + MB.w / 2, MB.y + 31);
}
function drawToolShape(g, kind, x, y, st) {
  g.save(); g.lineCap = 'round';
  switch (kind) {
    case 'match': {
      g.strokeStyle = st.burnt ? '#2a2018' : '#e8cf9a'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(x + 3, y + 5); g.lineTo(x + 40, y + 100); g.stroke();
      if (st.lit || st.burnt) { const L = Math.min(1, st.life / MATCH_LIFE) * 60 + 6; g.strokeStyle = '#2a2018'; g.beginPath(); g.moveTo(x + 3, y + 5); g.lineTo(x + 3 + L * 0.35, y + 5 + L * 0.92); g.stroke(); }
      g.fillStyle = st.lit || st.burnt ? '#2a1610' : '#c4252c';
      g.beginPath(); g.ellipse(x + 1, y + 1, 6, 9, -0.38, 0, 7); g.fill();
      break;
    }
    case 'lighter': {
      rr(g, x - 15, y + 14, 30, 64, 7); g.fillStyle = lg(g, y + 14, y + 78, ['#ff5a5a', '#a01818']); g.fill();
      g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x - 10, y + 18, 5, 54);
      rr(g, x - 15, y + 2, 30, 14, 3); g.fillStyle = '#c8c8cc'; g.fill();
      g.fillStyle = '#666'; g.beginPath(); g.arc(x + 9, y + 3, 6, 0, 7); g.fill();
      g.fillStyle = '#999'; g.fillRect(x - 5, y - 3, 9, 7);
      break;
    }
    case 'flint': {
      g.strokeStyle = '#4a4e55'; g.lineWidth = 7;
      g.beginPath(); g.moveTo(x - 32, y); g.lineTo(x + 32, y); g.stroke();
      g.lineWidth = 5; g.beginPath(); g.moveTo(x - 32, y); g.quadraticCurveTo(x - 38, y + 42, x, y + 44); g.quadraticCurveTo(x + 38, y + 42, x + 32, y); g.stroke();
      g.strokeStyle = '#9aa0a8'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 30, y - 2); g.lineTo(x + 30, y - 2); g.stroke();
      blob(g, x + 26, y - 16, 14, 10, 7, 0.25); g.fillStyle = '#3a3a44'; g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 20, y - 21, 6, 3);
      break;
    }
    case 'torch': {
      g.fillStyle = '#9a9ca0'; g.fillRect(x - 4, y, 8, 36);
      g.fillStyle = '#3a3a40'; g.fillRect(x - 8, y + 30, 16, 12);
      rr(g, x - 18, y + 42, 36, 72, 9); g.fillStyle = lg(g, y + 42, y + 114, ['#3a86ff', '#1a4ab0']); g.fill();
      g.fillStyle = '#ffd34d'; g.fillRect(x - 18, y + 66, 36, 14);
      g.fillStyle = '#c33'; g.beginPath(); g.arc(x + 12, y + 36, 5, 0, 7); g.fill();
      break;
    }
    case 'water': {
      g.strokeStyle = '#2a7fd0'; g.lineWidth = 7; g.beginPath(); g.moveTo(x + 2, y + 2); g.lineTo(x + 26, y + 26); g.stroke();
      g.fillStyle = '#2a7fd0'; g.beginPath(); g.ellipse(x + 2, y + 2, 8, 5, -0.8, 0, 7); g.fill();
      rr(g, x + 20, y + 16, 60, 48, 10); g.fillStyle = lg(g, y + 16, y + 64, ['#4aa3ff', '#1d5fae']); g.fill();
      g.strokeStyle = '#1d5fae'; g.lineWidth = 6; g.beginPath(); g.arc(x + 50, y + 16, 18, Math.PI, 0); g.stroke();
      break;
    }
    case 'blow': {
      g.font = `48px ${EMOJI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('💨', x + 36, y + 18);
      break;
    }
    case 'lens': {
      g.strokeStyle = '#6a4a2a'; g.lineWidth = 9; g.beginPath(); g.moveTo(x + 24, y - 36); g.lineTo(x + 62, y + 26); g.stroke();
      g.fillStyle = 'rgba(180,220,255,.35)'; g.strokeStyle = '#555'; g.lineWidth = 5;
      g.beginPath(); g.arc(x, y - 62, 32, 0, 7); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(x - 10, y - 74, 9, 5, -0.6, 0, 7); g.fill();
      break;
    }
    case 'hand': {
      g.font = `44px ${EMOJI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✋', x, y);
      break;
    }
  }
  g.restore();
}
function drawTool() {
  const k = tool.kind; if (k === 'hand') return;
  if (k === 'blow' && tool.active) {
    ctx.strokeStyle = 'rgba(220,235,255,.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a = Math.PI + rand(-0.6, 0.6), r0 = rand(10, 40), r1 = r0 + rand(40, 120);
      ctx.beginPath(); ctx.moveTo(tool.x + Math.cos(a) * r0, tool.y + Math.sin(a) * r0); ctx.lineTo(tool.x + Math.cos(a) * r1, tool.y + Math.sin(a) * r1); ctx.stroke();
    }
  }
  if (k === 'lens' && tool.active) {
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,240,180,${0.12 + tool.focus * 0.12})`;
    ctx.beginPath(); ctx.moveTo(tool.x - 30, tool.y - 62); ctx.lineTo(tool.x + 30, tool.y - 62); ctx.lineTo(tool.x, tool.y); ctx.fill();
    const s = 10 + tool.focus * 14; ctx.globalAlpha = 0.6 + tool.focus * 0.4; ctx.drawImage(FLAME_S[0], tool.x - s, tool.y - s, s * 2, s * 2);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  drawToolShape(ctx, k, tool.x, tool.y, tool);
  if ((k === 'match' && tool.lit) || (k === 'lighter' && tool.active)) {
    teardrop(tool.x + (k === 'match' ? 0 : -1), tool.y - (k === 'match' ? 4 : 3), (k === 'match' ? 18 : 24) * tool.size, Math.sin(simTime * 19) * 0.6 + rand(-0.3, 0.3));
  }
  if (k === 'torch' && tool.active) {
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, tool.y, 0, tool.y - 70);
    g.addColorStop(0, 'rgba(200,230,255,.95)'); g.addColorStop(0.5, 'rgba(90,150,255,.7)'); g.addColorStop(1, 'rgba(60,90,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(tool.x - 6, tool.y); ctx.quadraticCurveTo(tool.x, tool.y - 90, tool.x + 6, tool.y); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
}
function drawHints() {
  let h = null;
  if (tool.kind === 'match' && !tool.lit) h = tool.burnt ? { x: tool.x + 20, y: tool.y - 30, t: 'Touch for a new match!' } : { x: MB.x + MB.w / 2 + 40, y: MB.y - 40, t: 'Rub the match on the box! 👆' };
  if (!h && level && level.hint) h = level.hint();
  if (!h) return;
  const a = 0.75 + Math.sin(simTime * 5) * 0.25;
  ctx.font = 'bold 22px "Chalkboard SE","Comic Sans MS",sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.globalAlpha = a;
  const tw = ctx.measureText(h.t).width / 2 + 12, hx = clamp(h.x, tw, W - tw);
  ctx.strokeText(h.t, hx, h.y); ctx.fillStyle = '#ffe9a0'; ctx.fillText(h.t, hx, h.y);
  ctx.globalAlpha = 1;
}
function drawTexts() {
  ctx.font = 'bold 24px "Chalkboard SE","Comic Sans MS",sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 5;
  for (const t of texts) {
    ctx.globalAlpha = Math.min(1, t.life * 1.5);
    const tw = ctx.measureText(t.str).width / 2 + 12, x = clamp(t.x, tw, W - tw);
    ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(t.str, x, t.y); ctx.fillStyle = t.color; ctx.fillText(t.str, x, t.y);
  }
  ctx.globalAlpha = 1;
}
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = bgTop; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const gy = Math.floor((offY + GROUND * scale) * dpr); ctx.fillStyle = bgBottom; ctx.fillRect(0, gy, canvas.width, canvas.height - gy);
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, offX * dpr, offY * dpr);
  if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, W, H);
  if (level && level.tools.includes('match')) drawMatchbox();
  for (const o of objects) if (o.T.static) drawObj(o);
  for (const o of objects) if (!o.T.static && !o.held) drawObj(o);
  if (held) drawObj(held);
  drawLights();
  drawParts();
  drawTool();
  drawHints();
  drawTexts();
}

/* ===================== BACKGROUNDS ===================== */
function stars(g, n, maxY) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(255,255,255,${rand(.3, .9)})`; const s = rand(1, 2.4); g.fillRect(rand(0, W), rand(0, maxY), s, s); } }
function moon(g, x, y, r) {
  g.fillStyle = 'rgba(255,250,220,.15)'; g.beginPath(); g.arc(x, y, r * 2, 0, 7); g.fill();
  g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = 'rgba(200,190,160,.5)'; g.beginPath(); g.arc(x - r * .3, y - r * .2, r * .2, 0, 7); g.arc(x + r * .3, y + r * .3, r * .14, 0, 7); g.fill();
}
function pine(g, x, base, h, col) {
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i < 3; i++) { const y = base - h * (i * 0.28), w = h * (0.32 - i * 0.07); g.moveTo(x - w, y); g.lineTo(x, y - h * 0.45); g.lineTo(x + w, y); }
  g.fill(); g.fillRect(x - 3, base - 4, 6, 10);
}
function paintBg(kind) {
  bgKind = kind;
  const S = Math.min(2.5, scale * dpr);
  const c = mk(W * S, H * S), g = c.getContext('2d'); g.scale(S, S);
  const seed = Math.random; // visual randomness is fine
  if (kind === 'room' || kind === 'fireplace') {
    g.fillStyle = lg(g, 0, GROUND, ['#2c1f30', '#4a3036']); g.fillRect(0, 0, W, GROUND);
    g.fillStyle = 'rgba(255,255,255,.035)'; for (let x = 0; x < W; x += 60) g.fillRect(x, 0, 30, GROUND);
    if (kind === 'room') {
      rr(g, 140, 110, 230, 260, 8); g.fillStyle = '#6b4426'; g.fill();
      g.fillStyle = lg(g, 125, 355, ['#0a1030', '#26305a']); g.fillRect(155, 125, 200, 230);
      g.save(); g.beginPath(); g.rect(155, 125, 200, 230); g.clip(); stars(g, 40, 360); moon(g, 300, 170, 22); g.restore();
      g.fillStyle = '#6b4426'; g.fillRect(250, 125, 10, 230); g.fillRect(155, 235, 200, 10);
      rr(g, 880, 150, 170, 120, 6); g.fillStyle = '#8a6a3a'; g.fill(); g.fillStyle = '#2a4a5a'; g.fillRect(892, 162, 146, 96);
      g.fillStyle = '#3a6a3a'; g.beginPath(); g.moveTo(892, 258); g.lineTo(950, 195); g.lineTo(990, 230); g.lineTo(1038, 180); g.lineTo(1038, 258); g.fill();
    } else {
      g.fillStyle = '#7a3a28'; g.fillRect(350, 300, 500, GROUND - 300);
      for (let y = 300; y < GROUND; y += 22) for (let x = 350 + ((y / 22) % 2) * 22; x < 850; x += 44) { g.fillStyle = `rgb(${120 + rand(-15, 15)},${55 + rand(-8, 8)},${40 + rand(-8, 8)})`; g.fillRect(x + 1, y + 1, 41, 19); }
      g.fillStyle = lg(g, 400, GROUND, ['#0a0503', '#24120a']);
      g.beginPath(); g.moveTo(420, GROUND); g.lineTo(420, 450); g.quadraticCurveTo(600, 380, 780, 450); g.lineTo(780, GROUND); g.fill();
      rr(g, 320, 280, 560, 26, 5); g.fillStyle = '#6b4022'; g.fill();
      g.font = `40px ${EMOJI_FONT}`; g.textAlign = 'center'; g.fillText('🕰️', 420, 272); g.fillText('🪴', 800, 272);
    }
    g.fillStyle = '#5a361c'; g.fillRect(0, GROUND, W, H - GROUND);
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 2; for (let y = GROUND + 20; y < H; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.fillStyle = '#3a2210'; g.fillRect(0, GROUND - 6, W, 8);
    bgTop = '#2c1f30'; bgBottom = '#5a361c';
  } else if (kind === 'camp' || kind === 'dusk') {
    const sky = kind === 'camp' ? ['#0b0f2e', '#231f4a', '#5a2e5a', '#c0603a'] : ['#1d3870', '#5a5a9a', '#e0906a', '#f6c27a'];
    g.fillStyle = lg(g, 0, GROUND - 60, sky); g.fillRect(0, 0, W, GROUND);
    stars(g, kind === 'camp' ? 120 : 20, 350); moon(g, 990, 120, kind === 'camp' ? 28 : 18);
    g.fillStyle = kind === 'camp' ? '#2a1f40' : '#6a5a8a';
    g.beginPath(); g.moveTo(0, GROUND - 90); for (let x = 0; x <= W; x += 60) g.lineTo(x, GROUND - 120 - Math.sin(x * 0.01) * 50 - rand(0, 20)); g.lineTo(W, GROUND); g.lineTo(0, GROUND); g.fill();
    const tc = kind === 'camp' ? '#10142a' : '#2a3a2a';
    for (let x = -20; x < W + 40; x += rand(35, 70)) pine(g, x, GROUND - 20 + rand(-10, 10), rand(90, 170), tc);
    g.fillStyle = lg(g, GROUND - 30, H, kind === 'camp' ? ['#2a2214', '#1a120a'] : ['#3d5a2a', '#24361a']); g.fillRect(0, GROUND - 25, W, H - GROUND + 25);
    g.strokeStyle = kind === 'camp' ? '#3a3a1a' : '#4f7a34'; g.lineWidth = 2;
    for (let i = 0; i < 160; i++) { const x = rand(0, W), y = rand(GROUND - 22, GROUND + 6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-4, 4), y - rand(6, 14)); g.stroke(); }
    bgTop = sky[0]; bgBottom = kind === 'camp' ? '#1a120a' : '#24361a';
  } else if (kind === 'city') {
    g.fillStyle = lg(g, 0, GROUND, ['#02030c', '#0b1030', '#1c1840']); g.fillRect(0, 0, W, GROUND);
    stars(g, 160, 420); moon(g, 160, 110, 26);
    for (let x = 0; x < W;) {
      const bw = rand(50, 110), bh = rand(120, 330); g.fillStyle = '#0a0a18'; g.fillRect(x, GROUND - bh, bw, bh);
      for (let wy = GROUND - bh + 12; wy < GROUND - 20; wy += 22) for (let wx = x + 8; wx < x + bw - 12; wx += 18) if (Math.random() < 0.35) { g.fillStyle = Math.random() < 0.8 ? '#f6d36a' : '#8ad'; g.fillRect(wx, wy, 8, 10); }
      x += bw + rand(2, 12);
    }
    g.fillStyle = lg(g, GROUND - 10, H, ['#18240f', '#0c1408']); g.fillRect(0, GROUND - 10, W, H - GROUND + 10);
    bgTop = '#02030c'; bgBottom = '#0c1408';
  } else if (kind === 'lab') {
    g.fillStyle = '#26313e'; g.fillRect(0, 0, W, GROUND);
    g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 2;
    for (let x = 0; x < W; x += 50) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, GROUND); g.stroke(); }
    for (let y = 0; y < GROUND; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    // fire triangle poster
    rr(g, 70, 110, 250, 260, 10); g.fillStyle = '#f3ead2'; g.fill(); g.strokeStyle = '#8a6a3a'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#c0301a'; g.font = 'bold 22px "Chalkboard SE",sans-serif'; g.textAlign = 'center'; g.fillText('THE FIRE TRIANGLE', 195, 145);
    g.strokeStyle = '#e85a1a'; g.lineWidth = 6; g.beginPath(); g.moveTo(195, 170); g.lineTo(290, 320); g.lineTo(100, 320); g.closePath(); g.stroke();
    g.font = `34px ${EMOJI_FONT}`; g.fillText('🔥', 195, 270);
    g.fillStyle = '#333'; g.font = 'bold 18px "Chalkboard SE",sans-serif';
    g.fillText('HEAT', 195, 350); g.save(); g.translate(130, 240); g.rotate(-1.0); g.fillText('FUEL', 0, 0); g.restore();
    g.save(); g.translate(262, 240); g.rotate(1.0); g.fillText('AIR', 0, 0); g.restore();
    // shelf
    g.fillStyle = '#5a4a3a'; g.fillRect(860, 240, 260, 12);
    g.font = `46px ${EMOJI_FONT}`; g.fillText('🧪', 900, 232); g.fillText('⚗️', 970, 232); g.fillText('🧯', 1050, 232);
    g.fillStyle = '#3a3a44'; g.fillRect(0, GROUND, W, H - GROUND);
    for (let x = 0; x < W; x += 50) for (let y = GROUND; y < H; y += 50) { if (((x + y) / 50) % 2 === 0) { g.fillStyle = '#4a4a56'; g.fillRect(x, y, 50, 50); } }
    bgTop = '#26313e'; bgBottom = '#3a3a44';
  }
  bgCanvas = c;
}

/* ===================== LEVELS ===================== */
const CANDLE_COLS = ['#ff6b8a', '#6ab8ff', '#ffd34d', '#7be07b', '#c38bff', '#ff9a4d'];
const isBurningLog = o => (o.key === 'log' && o.burning) || o.key === 'charcoal';
const LEVELS = [
  {
    id: 'candle', name: 'First Flame', icon: '🕯️', bg: 'room', tools: ['match', 'hand'], drawer: ['candle', 'paper'],
    goal: 'Light the candle', text: 'Rub the match on the matchbox to light it. Then touch the flame to the candle wick!',
    fact: 'Rubbing makes heat — that’s called friction. The special match head gets so hot it catches fire!',
    setup() { spawn('table', 600, GROUND); spawn('candle', 600, 480); },
    progress() { return objects.some(o => o.key === 'candle' && o.burning) ? 1 : 0; }
  },
  {
    id: 'cake', name: 'Birthday Cake', icon: '🎂', bg: 'room', tools: ['match', 'blow', 'hand'], drawer: ['cakeCandle'],
    goal: 'Light all 6 candles', text: 'It’s a birthday! Light every candle on the cake before your match burns out.',
    fact: 'Tip: you can light a match from a candle that is already burning. When you are done, make a wish and blow them out with 💨!',
    setup() { spawn('table', 600, GROUND); spawn('cake', 600, 480); for (let i = 0; i < 6; i++) spawn('cakeCandle', 490 + i * 44, 370, { color: CANDLE_COLS[i] }); },
    progress() { return Math.min(1, objects.filter(o => o.key === 'cakeCandle' && o.burning).length / 6); },
    label() { return objects.filter(o => o.key === 'cakeCandle' && o.burning).length + ' / 6'; }
  },
  {
    id: 'fireplace', name: 'Cozy Fireplace', icon: '🏠', bg: 'fireplace', tools: ['hand', 'match', 'blow'], drawer: ['newspaper', 'twig', 'log'],
    goal: 'Get a big log burning', text: 'Build a fire on the grate! Logs are hard to light. Start with paper, then twigs on top, then the logs.',
    fact: 'Small, thin things catch fire fast. Big logs need lots of heat first — so firefighters say: start small, grow big!',
    setup() {
      spawn('grate', 600, GROUND);
      spawn('newspaper', 250, GROUND); spawn('newspaper', 330, GROUND);
      for (let i = 0; i < 4; i++) place('twig', 870);
      place('log', 1000); place('log', 1000);
    },
    progress() { return objects.some(isBurningLog) ? 1 : 0; }
  },
  {
    id: 'spark', name: 'Flint & Steel', icon: '⚡', bg: 'camp', tools: ['flint', 'blow', 'hand'], drawer: ['tinder', 'cotton', 'twig', 'log'],
    goal: 'Make a campfire — light a log!', text: 'No matches out here! Scrape the steel fast above the dry grass to make sparks. When it glows, blow on it 💨, then add twigs and logs.',
    fact: 'Sparks are tiny bits of super-hot metal. They only catch on fluffy, dry things like dry grass or cotton.',
    setup() {
      spawn('pitstone', 470, GROUND); spawn('pitstone', 730, GROUND);
      spawn('tinder', 600, GROUND); spawn('cotton', 330, GROUND); spawn('leaf', 380, GROUND);
      for (let i = 0; i < 5; i++) place('twig', 860);
      place('log', 1000); place('log', 1000);
    },
    progress() { return objects.some(isBurningLog) ? 1 : 0; },
    hint() { return tool.kind === 'flint' && !objects.some(o => o.burning) && simTime < 25 ? { x: 600, y: 560, t: 'Swipe fast up here! ⚡' } : null; }
  },
  {
    id: 'marsh', name: 'Marshmallows', icon: '🍡', bg: 'camp', tools: ['hand', 'blow', 'water'], drawer: ['marshmallow', 'log', 'twig'],
    goal: 'Toast a marshmallow golden brown', text: 'Hold a marshmallow near the campfire. Not too close… or it will catch fire!',
    fact: 'Heat makes the sugar in a marshmallow turn brown. Too much heat and the sugar burns black!',
    setup() {
      spawn('pitstone', 470, GROUND); spawn('pitstone', 730, GROUND);
      spawn('log', 600, GROUND, { lit: 1 }); place('log', 600, { lit: 1, w: 130 }); place('twig', 600, { lit: 1 });
      [220, 290, 360].forEach(x => spawn('marshmallow', x, 440));
      place('log', 990); place('log', 990);
    },
    progress() { return objects.some(o => o.T.marsh && !o.burning && o.toast >= 0.45 && o.toast <= 0.9) ? 1 : 0; }
  },
  {
    id: 'popcorn', name: 'Popcorn Party', icon: '🍿', bg: 'camp', tools: ['hand', 'blow', 'water'], drawer: ['kernel', 'log', 'twig'],
    goal: 'Pop 20 popcorn kernels', text: 'The pan sits over the fire. Make the fire hot enough to pop the corn! Add logs or blow on it.',
    fact: 'Each kernel has a tiny drop of water inside. When it gets hot, the water turns to steam and POP!',
    setup() {
      spawn('pillar', 455, GROUND); spawn('pillar', 745, GROUND);
      spawn('pan', 600, 550); spawn('wall', 454, 532); spawn('wall', 746, 532);
      spawn('log', 600, GROUND, { lit: 0.3, w: 120 });
      for (let i = 0; i < 30; i++) spawn('kernel', 470 + (i % 20) * 13, 532 - Math.floor(i / 20) * 13);
      place('log', 980); place('log', 980); place('twig', 980);
    },
    progress() { return Math.min(1, stats.popped / 20); }, label() { return stats.popped + ' / 20'; }
  },
  {
    id: 'lab', name: 'Burn or Not?', icon: '🧪', bg: 'lab', tools: ['hand', 'water', 'blow'], showTests: true,
    drawer: ['paper', 'rock', 'ice', 'spoon', 'apple', 'sock', 'book', 'teddy', 'duck', 'leaf', 'pinecone', 'coin', 'balloon', 'coal', 'cardboard', 'twig', 'kernel', 'marshmallow', 'candle'],
    goal: 'Test 8 different things', text: 'Science time! Drag things into the burner flame. What burns? What doesn’t? Tap the items on the right to get more.',
    fact: 'Fire needs 3 things: FUEL, HEAT and AIR. Rocks and metal are not fuel, so they just get hot!',
    setup() { spawn('burner', 600, GROUND); spawn('paper', 300, GROUND); spawn('rock', 370, GROUND); spawn('ice', 860, GROUND); spawn('spoon', 920, GROUND); },
    progress() { return Math.min(1, Object.keys(stats.tested).length / 8); }, label() { return Object.keys(stats.tested).length + ' / 8'; }
  },
  {
    id: 'bonfire', name: 'Big Bonfire', icon: '🔥', bg: 'camp', tools: ['hand', 'lighter', 'blow', 'water'], drawer: ['log', 'plank', 'cardboard', 'newspaper', 'twig', 'pinecone'],
    goal: 'Make a HUGE bonfire', text: 'Light the pile and build the biggest fire you can! Throw on more wood to fill the fire meter.',
    fact: 'Big fires make their own wind: hot air rises and pulls fresh air in at the bottom. That feeds the fire even more!',
    setup() {
      for (const x of [560, 620, 680]) spawn('newspaper', x, GROUND);
      place('cardboard', 580); place('cardboard', 660);
      for (let i = 0; i < 3; i++) { place('twig', 590); place('twig', 640); }
      place('plank', 620); place('log', 610); place('log', 610); place('plank', 610); place('log', 610);
      place('log', 980); place('log', 980); place('plank', 980); place('cardboard', 250); place('pinecone', 320); place('pinecone', 350);
    },
    progress() { return Math.min(1, stats.maxPower / 24); }, label() { return 'Fire power ' + Math.round(Math.min(1, stats.maxPower / 24) * 100) + '%'; }
  },
  {
    id: 'fireworks', name: 'Fireworks Show', icon: '🎆', bg: 'city', tools: ['lighter', 'hand'], drawer: ['rocket', 'fountain'],
    goal: 'Launch 5 rockets', text: 'Light the fuse at the bottom of a rocket, then watch the sky! Fountains spray sparks that can light the rockets too.',
    fact: 'Firework colors come from metals: copper makes blue, strontium makes red and sodium makes yellow!',
    setup() {
      for (let i = 0; i < 6; i++) { const o = spawn('rocket', 340 + i * 105, GROUND, { color: ['#e33', '#38f', '#3c5', '#fc3', '#c4f', '#f83'][i] }); o.colorIdx = [0, 1, 2, 3, 4, 6][i]; }
      spawn('fountain', 200, GROUND, { color: '#c33' }); spawn('fountain', 1000, GROUND, { color: '#36c' });
    },
    progress() { return Math.min(1, stats.launched / 5); }, label() { return stats.launched + ' / 5'; }
  },
  {
    id: 'castle', name: 'Wooden Castle', icon: '🏰', bg: 'dusk', tools: ['torch', 'hand', 'blow', 'water'], drawer: ['block', 'plank', 'log'],
    goal: 'Burn down the wooden castle', text: 'A big wooden castle! Use the blow torch to set it on fire and watch it fall down.',
    fact: 'Fire climbs upward because hot air rises — that’s why the top of a building catches fire fast.',
    setup() {
      const xs = []; for (let i = 0; i < 10; i++) xs.push(375 + i * 50);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 10; i++) { if (i === 4 || i === 5) continue; spawn('block', xs[i], GROUND - r * 50); }
      for (let i = 0; i < 5; i++) spawn('block', 400 + i * 100, GROUND - 100, { w: 100, h: 25 });
      for (let i = 0; i < 10; i++) spawn('block', xs[i], GROUND - 125);
      for (let r = 0; r < 3; r++) for (const i of [0, 1, 8, 9]) spawn('block', xs[i], GROUND - 175 - r * 50);
      for (const x of [362.5, 412.5, 787.5, 837.5]) spawn('block', x, GROUND - 325, { w: 25, h: 25 });
      for (const i of [3, 6]) spawn('block', xs[i], GROUND - 175, { w: 25, h: 25 });
      this.total = objects.filter(o => o.key === 'block').reduce((s, o) => s + o.maxFuel, 0);
      this.ids = new Set(objects.filter(o => o.key === 'block').map(o => o.id));
    },
    burned() { let rem = 0; for (const o of objects) if (this.ids.has(o.id)) rem += Math.max(0, o.fuel); return 1 - rem / this.total; },
    progress() { return Math.min(1, this.burned() / 0.55); }, label() { return Math.round(this.burned() * 100) + '% burned'; }
  }
];
const SANDBOX = {
  id: 'sandbox', name: 'Free Play', icon: '🧯', bg: 'camp', sandbox: true, showTests: true,
  tools: ['hand', 'match', 'lighter', 'flint', 'torch', 'blow', 'water', 'lens'], drawer: ALL_ITEMS,
  goal: 'Free play! Add anything and burn it 🔥', text: 'Everything is unlocked. Tap items on the right to add them, pick a tool below and experiment!',
  fact: 'Try: put ice on the fire, pop corn on a rock, toast marshmallows, light a fountain next to rockets…',
  setup() { spawn('pitstone', 470, GROUND); spawn('pitstone', 730, GROUND); spawn('tinder', 600, GROUND); place('twig', 600); place('log', 600); place('log', 1000); },
  progress: null
};

/* ===================== UI ===================== */
const $ = id => document.getElementById(id);
let unlocked = +(localStorage.getItem('flamelab.unlocked') || 0);
let done = JSON.parse(localStorage.getItem('flamelab.done') || '{}');

function toolIcon(kind) {
  const d = TOOLDEF[kind];
  if (d.emoji) { const s = document.createElement('span'); s.textContent = d.emoji; return s; }
  const c = mk(124, 124), g = c.getContext('2d'); g.scale(2, 2);
  const fit = { match: [24, 6, 0.52], lighter: [31, 9, 0.62], flint: [33, 26, 0.7], torch: [31, 4, 0.5], water: [12, 18, 0.62] }[kind];
  g.translate(fit[0], fit[1]); g.scale(fit[2], fit[2]);
  drawToolShape(g, kind, 0, 0, { lit: false, burnt: false, life: 0 });
  if (kind === 'lighter' || kind === 'torch') { g.font = `30px ${EMOJI_FONT}`; }
  return c;
}
function buildToolbar() {
  const tb = $('toolbar'); tb.innerHTML = '';
  for (const k of level.tools) {
    const b = document.createElement('button'); b.className = 'tool'; b.dataset.k = k;
    b.appendChild(toolIcon(k));
    const l = document.createElement('div'); l.className = 'lbl'; l.textContent = TOOLDEF[k].name; b.appendChild(l);
    b.addEventListener('pointerdown', e => { e.preventDefault(); Sound.init(); selectTool(k); Sound.click(); });
    tb.appendChild(b);
  }
}
function selectTool(k) {
  tool.kind = k; resetTool();
  document.querySelectorAll('.tool').forEach(b => b.classList.toggle('sel', b.dataset.k === k));
}
function buildDrawer() {
  const d = $('drawer'); d.innerHTML = '';
  const list = level.drawer || [];
  d.classList.toggle('hidden', !list.length);
  if (!list.length) return;
  const t = document.createElement('div'); t.className = 'drawerTitle'; t.textContent = 'Tap to add'; d.appendChild(t);
  for (const k of list) {
    const b = document.createElement('button'); b.className = 'item'; b.title = TYPES[k].name;
    const img = document.createElement('img'); img.src = itemIcon(k); b.appendChild(img);
    b.addEventListener('click', () => { Sound.init(); addFromDrawer(k); });
    d.appendChild(b);
  }
}
function addFromDrawer(k) {
  const T = TYPES[k];
  if (T.marsh) { spawn('marshmallow', rand(200, 400), rand(300, 380)); }
  else {
    const o = spawn(k, rand(320, 880), rand(60, 140) + T.h);
    o.vy = 50;
  }
  Sound.click();
  if (objects.length > 180) { const old = objects.find(o => !o.T.static && !o.burning && !o.held); if (old) kill(old); }
}
function updateTestsUI() {
  const el = $('tests'); el.innerHTML = '';
  if (!level || !level.showTests) return;
  for (const [k, r] of Object.entries(stats.tested)) {
    const c = document.createElement('div'); c.className = 'chip ' + (r === 'burns' ? 'burns' : 'nope');
    const img = document.createElement('img'); img.src = itemIcon(k); c.appendChild(img);
    c.appendChild(document.createTextNode(r === 'burns' ? '🔥' : r === 'nope' ? '🛡️' : r === 'melts' ? '💧' : r === 'pops' ? '🍿' : '💦'));
    el.appendChild(c);
  }
}
let lastGoalUpdate = 0;
function updateGoalUI() {
  if (!level) return;
  const p = level.progress ? level.progress() : 0;
  $('goalFill').style.width = (level.progress && !goalDone ? p * 100 : 100) + '%';
  $('goalText').textContent = goalDone ? '✅ ' + level.goal : level.goal + (level.label ? '  —  ' + level.label() : '');
  $('goalBox').classList.toggle('done', goalDone);
}
function checkGoal() {
  if (!level || !level.progress || goalDone) return;
  if (level.progress() >= 1) {
    goalDone = true; Sound.jingle();
    for (let i = 0; i < 3; i++) setTimeout(() => { const o = { x: rand(300, 900), y: rand(120, 260), w: 0, h: 0, alive: true }; o.colorIdx = (Math.random() * 7) | 0; explode(o); }, i * 350);
    const idx = levelIdx;
    done[LEVELS[idx].id] = true; localStorage.setItem('flamelab.done', JSON.stringify(done));
    if (idx + 1 > unlocked) { unlocked = idx + 1; localStorage.setItem('flamelab.unlocked', unlocked); }
    setTimeout(() => {
      if (levelIdx !== idx) return;
      $('winText').textContent = WIN_MSG[LEVELS[idx].id] || 'Awesome fire-making!';
      $('winNext').style.display = idx + 1 < LEVELS.length ? '' : 'none';
      $('winStay').textContent = idx + 1 < LEVELS.length ? 'Keep playing' : 'Keep playing';
      if (idx + 1 >= LEVELS.length) $('winText').textContent += ' You finished every level! Free Play is all yours. 🔥';
      $('win').classList.remove('hidden'); paused = true;
    }, 1700);
  }
}
const WIN_MSG = {
  candle: 'Your first flame! The candle is glowing. 🕯️',
  cake: 'Happy birthday! Now make a wish and try blowing them out with 💨.',
  fireplace: 'Toasty! Paper → twigs → logs. That’s how real fires are built.',
  spark: 'Like a real explorer — fire with no matches!',
  marsh: 'Perfectly golden. Yum! 😋 (Try burning one too…)',
  popcorn: 'Pop pop pop! Popcorn party! 🍿',
  lab: 'Great science! You found out what burns and what doesn’t.',
  bonfire: 'WOW, what a bonfire! 🔥🔥🔥',
  fireworks: 'Ooooh! Aaaah! What a show! 🎆',
  castle: 'The castle is burning down! 🏰🔥'
};

function startLevel(i) {
  const L = i === 'sandbox' ? SANDBOX : LEVELS[i];
  level = L; levelIdx = i === 'sandbox' ? -1 : i;
  objects = []; parts = []; texts = []; heat.fill(0); heat2.fill(0);
  stats = { popped: 0, launched: 0, tested: {}, power: 0, maxPower: 0 };
  goalDone = false; simTime = 0; held = null; ptr.down = false;
  L.setup();
  paintBg(L.bg);
  buildToolbar(); buildDrawer(); updateTestsUI();
  selectTool(L.tools.includes('match') ? 'match' : L.tools[0] === 'hand' && L.tools.length > 1 ? L.tools[1] : L.tools[0]);
  $('levelName').textContent = L.sandbox ? 'Free Play' : `Level ${i + 1} · ${L.name}`;
  $('btnClear').classList.toggle('hidden', !L.sandbox);
  updateGoalUI();
  $('menu').classList.add('hidden'); $('win').classList.add('hidden');
  $('introIcon').textContent = L.icon; $('introTitle').textContent = L.name; $('introText').textContent = L.text; $('introFact').textContent = '💡 ' + L.fact;
  $('intro').classList.remove('hidden'); paused = true;
  // warm up the fire a bit so pre-lit levels look alive
  for (let k = 0; k < 30; k++) step(DT);
}
function showMenu() {
  paused = true; level = null; objects = []; parts = [];
  $('menu').classList.remove('hidden'); $('intro').classList.add('hidden'); $('win').classList.add('hidden');
  const grid = $('levelGrid'); grid.innerHTML = '';
  LEVELS.forEach((L, i) => {
    const b = document.createElement('button'); b.className = 'lvl' + (i > unlocked ? ' locked' : '');
    b.innerHTML = `<span class="num">${i + 1}</span>${done[L.id] ? '<span class="ok">⭐</span>' : ''}<div class="ic">${L.icon}</div><div class="nm">${L.name}</div>`;
    b.addEventListener('click', () => { Sound.init(); if (i > unlocked) { Sound.out(); b.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 250); return; } startLevel(i); });
    grid.appendChild(b);
  });
  const s = document.createElement('button'); s.className = 'lvl sandbox';
  s.innerHTML = `<div class="ic">🔥</div><div><div class="nm">Free Play</div><div class="ds">All tools, all items, no rules!</div></div>`;
  s.addEventListener('click', () => { Sound.init(); startLevel('sandbox'); });
  grid.appendChild(s);
}
$('introGo').addEventListener('click', () => { Sound.init(); $('intro').classList.add('hidden'); paused = false; });
$('winStay').addEventListener('click', () => { $('win').classList.add('hidden'); paused = false; });
$('winNext').addEventListener('click', () => { startLevel(levelIdx + 1); });
$('btnMenu').addEventListener('click', () => { Sound.init(); showMenu(); });
$('btnReset').addEventListener('click', () => { Sound.init(); startLevel(levelIdx === -1 ? 'sandbox' : levelIdx); $('intro').classList.add('hidden'); paused = false; });
$('btnClear').addEventListener('click', () => { for (const o of objects) if (!o.T.static) kill(o); parts = []; heat.fill(0); });
function updateSoundBtn() { $('btnSound').textContent = Sound.muted ? '🔇' : '🔊'; }
$('btnSound').addEventListener('click', () => { Sound.init(); Sound.toggle(); updateSoundBtn(); });
updateSoundBtn();

/* ===================== AUDIO MIX ===================== */
function audioTick() {
  if (!Sound.ctx) return;
  const pw = level ? stats.power : 0;
  const live = level && !paused;
  Sound.setLoop('roar', live ? clamp(pw * 0.025, 0, 0.55) : 0);
  if (live && Math.random() < clamp(pw * 0.02, 0, 0.5)) Sound.crackle(clamp(0.5 + pw * 0.03, 0.5, 1.4));
  Sound.setLoop('wind', live && tool.kind === 'blow' && tool.active ? 0.45 : 0);
  let hiss = live && tool.kind === 'torch' && tool.active ? 0.3 : 0;
  if (live) for (const o of objects) if (o.burning && (o.T.rocket || o.T.fountain)) hiss = Math.max(hiss, 0.25);
  Sound.setLoop('hiss', hiss);
  Sound.setLoop('water', live && tool.kind === 'water' && tool.active ? 0.3 : 0);
}

/* ===================== MAIN LOOP ===================== */
let lastT = performance.now(), acc = 0;
function inputFrame(dt) {
  const vx = (ptr.x - ptr.fx) / dt, vy = (ptr.y - ptr.fy) / dt;
  ptr.fx = ptr.x; ptr.fy = ptr.y;
  ptr.vx = lerp(ptr.vx, vx, 0.5); ptr.vy = lerp(ptr.vy, vy, 0.5);
  frameSpeed = ptr.down ? lerp(frameSpeed, Math.hypot(vx, vy), 0.5) : 0;
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastT) / 1000; lastT = now; if (dt > 0.1) dt = 0.1;
  if (dt > 0) inputFrame(dt);
  if (level && !paused) {
    acc += dt; let n = 0;
    while (acc >= DT && n < 4) { step(DT); acc -= DT; n++; }
    if (n === 4) acc = 0;
  } else if (level) {
    // keep particles alive behind modals
    acc += dt; while (acc >= DT) { updateParts(DT); acc -= DT; }
  }
  if (level) {
    render();
    if (now - lastGoalUpdate > 150) { updateGoalUI(); lastGoalUpdate = now; }
  }
  audioTick();
}

resize();
showMenu();
requestAnimationFrame(frame);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}
// debug / test hooks
window.G = {
  TUNE, LEVELS, TYPES, start: startLevel, menu: showMenu, step: n => { for (let i = 0; i < n; i++) step(DT); },
  // deterministic test driver: run `sec` seconds; fn(t) may return [x,y] (finger down at world pos) or null (finger up)
  run(sec, fn) {
    const n = Math.round(sec / DT);
    for (let i = 0; i < n; i++) {
      const p = fn ? fn(i * DT) : null;
      if (p && !ptr.down) { const s = this.toScreen(p[0], p[1]); canvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: s.x, clientY: s.y, pointerId: 9, bubbles: true, cancelable: true })); }
      else if (p) { ptr.x = p[0]; ptr.y = p[1]; }
      else if (!p && ptr.down) endPointer({ pointerId: ptr.id });
      inputFrame(DT); step(DT);
    }
    if (ptr.down) endPointer({ pointerId: ptr.id });
  },
  render: () => render(),
  get objects() { return objects; }, get parts() { return parts; }, get stats() { return stats; }, get heat() { return heat; },
  tool, ptr, spawn, place, toScreen: (x, y) => ({ x: offX + x * scale, y: offY + y * scale }), selectTool, ignite, getHeat, setPaused: v => { paused = v; }, get goalDone() { return goalDone; }
};
})();
