// Âm thanh tổng hợp bằng WebAudio — không cần file âm thanh.
let ctx = null;
let master = null;
let noiseBuf = null;
let enabled = localStorage.getItem('phoi.sound') !== 'off';

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.8 : 0;
    master.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = (Math.random() * 2 - 1) * 0.5 + b * 4; }
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export function setEnabled(on) {
  enabled = on;
  localStorage.setItem('phoi.sound', on ? 'on' : 'off');
  if (master) master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}
export const isEnabled = () => enabled;

function noiseSrc() {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf; s.loop = true;
  s.loopStart = Math.random(); s.loopEnd = 1.9;
  return s;
}

/** Tiếng ồn lặp có bộ lọc — dùng cho rít, xì oxi, thổi. */
export class Loop {
  constructor({ type = 'bandpass', freq = 900, q = 0.8, gain = 0.25 } = {}) {
    this.opts = { type, freq, q, gain }; this.on = false;
  }
  start() {
    if (!ctx || this.on) return;
    this.on = true;
    this.src = noiseSrc();
    this.f = ctx.createBiquadFilter(); this.f.type = this.opts.type; this.f.frequency.value = this.opts.freq; this.f.Q.value = this.opts.q;
    this.g = ctx.createGain(); this.g.gain.value = 0;
    this.src.connect(this.f).connect(this.g).connect(master);
    this.src.start();
    this.g.gain.setTargetAtTime(this.opts.gain, ctx.currentTime, 0.08);
  }
  set(level = 1, freq) {
    if (!this.on) return;
    this.g.gain.setTargetAtTime(this.opts.gain * level, ctx.currentTime, 0.05);
    if (freq) this.f.frequency.setTargetAtTime(freq, ctx.currentTime, 0.05);
  }
  stop() {
    if (!this.on) return;
    this.on = false;
    const { src, g } = this;
    g.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    setTimeout(() => { try { src.stop(); } catch {} }, 400);
  }
}

/** Tiếng phù — nhả khói, thở ra. */
export function whoosh(dur = 1, gain = 0.35, from = 1400, to = 300) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const s = noiseSrc();
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.7;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.1);
}

/** Tiếng lách tách của điếu thuốc. */
export function crackle(n = 3) {
  if (!ctx) return;
  for (let i = 0; i < n; i++) {
    const t = ctx.currentTime + Math.random() * 0.25;
    const s = noiseSrc();
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500 + Math.random() * 3000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25 * Math.random(), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.015 + Math.random() * 0.02);
    s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.06);
  }
}

export function pop() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const s = noiseSrc();
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(6000, t); f.frequency.exponentialRampToValueAtTime(200, t + 0.25);
  const g = ctx.createGain(); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.35);
  const o = ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
  const og = ctx.createGain(); og.gain.setValueAtTime(0.7, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  o.connect(og).connect(master); o.start(t); o.stop(t + 0.3);
}

export function blip(freq = 600, dur = 0.08, gain = 0.12, type = 'sine') {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 1.6, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}

export function ding() { blip(880, 0.18, 0.12); setTimeout(() => blip(1320, 0.22, 0.1), 90); }

/** Tiếng cao su kêu kít khi thổi bóng. */
export class Squeak {
  start() {
    if (!ctx || this.o) return;
    this.o = ctx.createOscillator(); this.o.type = 'sawtooth'; this.o.frequency.value = 180;
    this.lfo = ctx.createOscillator(); this.lfo.frequency.value = 23;
    const lg = ctx.createGain(); lg.gain.value = 18; this.lfo.connect(lg).connect(this.o.frequency);
    this.f = ctx.createBiquadFilter(); this.f.type = 'bandpass'; this.f.frequency.value = 900; this.f.Q.value = 6;
    this.g = ctx.createGain(); this.g.gain.value = 0;
    this.o.connect(this.f).connect(this.g).connect(master);
    this.o.start(); this.lfo.start();
    this.g.gain.setTargetAtTime(0.05, ctx.currentTime, 0.05);
  }
  set(p) { if (this.o) { this.o.frequency.setTargetAtTime(160 + p * 260, ctx.currentTime, 0.05); this.f.frequency.setTargetAtTime(700 + p * 1200, ctx.currentTime, 0.05); } }
  stop() {
    if (!this.o) return;
    const { o, lfo, g } = this; this.o = null;
    g.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    setTimeout(() => { try { o.stop(); lfo.stop(); } catch {} }, 300);
  }
}
