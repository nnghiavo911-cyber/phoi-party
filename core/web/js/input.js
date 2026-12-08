// Gộp các cách "giữ": nút giữ, phím Space, thổi vào micro.
export class HoldInput {
  constructor({ button, onStart, onEnd }) {
    this.onStart = onStart; this.onEnd = onEnd;
    this.sources = new Set();
    this.button = button;
    this.since = 0;

    const down = (e) => { e.preventDefault(); try { button.setPointerCapture(e.pointerId); } catch {} this.press('pointer'); };
    const up = () => this.release('pointer');
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('lostpointercapture', up);
    button.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || e.repeat || isTyping(e)) return;
      e.preventDefault(); this.press('key');
    });
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') this.release('key'); });
    window.addEventListener('blur', () => { this.release('key'); this.release('pointer'); });
  }
  get holding() { return this.sources.size > 0; }
  get heldFor() { return this.holding ? (performance.now() - this.since) / 1000 : 0; }
  press(src) {
    const was = this.holding;
    this.sources.add(src);
    if (!was) { this.since = performance.now(); this.button.classList.add('is-down'); this.onStart?.(); }
  }
  release(src) {
    if (!this.sources.has(src)) return;
    this.sources.delete(src);
    if (!this.holding) { const d = (performance.now() - this.since) / 1000; this.button.classList.remove('is-down'); this.onEnd?.(d); }
  }
}

function isTyping(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

/** Nhận biết thổi vào micro: âm lượng vượt ngưỡng nền một khoảng. */
export class BlowDetector {
  constructor(hold, levelEl) {
    this.hold = hold; this.levelEl = levelEl; this.on = false;
  }
  static supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext; }
  async start(audioCtxFactory) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = audioCtxFactory?.() || new AC();
    this.stream = stream;
    const src = this.ctx.createMediaStreamSource(stream);
    // tiếng thổi giàu tần số thấp -> lọc thông thấp cho đỡ bắt tiếng nói
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024;
    src.connect(lp).connect(this.an);
    this.buf = new Float32Array(this.an.fftSize);
    this.floor = 0.01; this.above = 0; this.below = 0; this.on = true;
    this.tick();
  }
  tick = () => {
    if (!this.on) return;
    this.an.getFloatTimeDomainData(this.buf);
    let s = 0; for (const v of this.buf) s += v * v;
    const rms = Math.sqrt(s / this.buf.length);
    if (!this.hold.sources.has('mic')) this.floor = this.floor * 0.995 + Math.min(rms, 0.05) * 0.005;
    const thr = Math.max(0.035, this.floor * 5);
    if (rms > thr) { this.above += 1; this.below = 0; } else { this.below += 1; this.above = 0; }
    if (this.above > 3) this.hold.press('mic');
    if (this.below > 10) this.hold.release('mic');
    if (this.levelEl) this.levelEl.style.transform = `scaleX(${Math.min(1, rms / (thr * 1.6))})`;
    requestAnimationFrame(this.tick);
  };
  stop() {
    this.on = false;
    this.hold.release('mic');
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.levelEl) this.levelEl.style.transform = 'scaleX(0)';
  }
}
