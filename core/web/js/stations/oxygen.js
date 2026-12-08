import { Smoke, Bubbles, rand } from '../fx.js';
import * as sfx from '../audio.js';

const PHASES = [
  { key: 'in', label: 'Hít vào', dur: 4, wantHold: true },
  { key: 'hold', label: 'Giữ', dur: 4, wantHold: true },
  { key: 'out', label: 'Thở ra', dur: 4, wantHold: false },
  { key: 'rest', label: 'Nghỉ', dur: 4, wantHold: false },
];

// Trạm Oxi: bình oxi ảo + quả cầu nhịp thở, có chế độ thở theo nhịp 4‑4‑4‑4.
export class OxygenStation {
  constructor(app) {
    this.app = app;
    this.id = 'oxygen';
    this.title = 'Oxi';
    this.hint = 'Giữ để hít oxi, thả ra để thở ra. Bật “Thở theo nhịp” để tập thở hộp 4‑4‑4‑4.';
    this.tank = 1;
    this.lung = 0;
    this.spo2 = 96;
    this.bpm = 82;
    this.orb = 0.2;
    this.mode = 'free';
    this.phase = 0; this.phaseT = 0; this.score = []; this.cycles = 0;
    this.vapor = new Smoke('190,235,255', 500);
    this.bubbles = new Bubbles();
    this.hiss = new sfx.Loop({ type: 'highpass', freq: 3200, q: 0.5, gain: 0.08 });
    this.refillFx = 0;
  }

  controls(el) {
    el.innerHTML = `<div class="seg"><button data-m="free">Tự do</button><button data-m="guide">Thở theo nhịp</button></div>`;
    const sync = () => el.querySelectorAll('button').forEach((b) => b.classList.toggle('is-on', b.dataset.m === this.mode));
    el.querySelectorAll('button').forEach((b) => b.onclick = () => { this.mode = b.dataset.m; this.phase = 0; this.phaseT = 0; this.score = []; sync(); });
    sync();
  }

  stats() {
    const s = [
      { label: 'SpO₂', value: Math.round(this.spo2), unit: '%' },
      { label: 'Nhịp tim', value: Math.round(this.bpm), unit: 'bpm' },
      { label: 'Bình', value: Math.round(this.tank * 100), unit: '%' },
    ];
    if (this.mode === 'guide') s.push({ label: 'Đúng nhịp', value: this.accuracy(), unit: '%' });
    return s;
  }
  accuracy() { return this.score.length ? Math.round((this.score.reduce((a, b) => a + b, 0) / this.score.length) * 100) : 0; }

  get secondary() { return { label: '🔄 Đổi bình', onClick: () => { this.tank = 1; this.refillFx = 1; sfx.whoosh(0.5, 0.15, 4000, 1500); } }; }
  get send() {
    return { label: '🫧 Chia oxi', enabled: this.tank > 0.2 && this.app.hasTarget(), onClick: () => {
      this.tank -= 0.2; this.app.sendToTarget({ kind: 'oxygen', amount: 0.2 }); sfx.blip(500, 0.1);
    } };
  }
  status() {
    if (this.app.holding) return { action: 'breathe-in', level: this.lung };
    return { action: this.orb > 0.25 ? 'breathe-out' : 'idle', level: this.lung };
  }

  receiveOxygen(amount) { this.tank = Math.min(1.5, this.tank + amount); this.refillFx = 1; }

  holdStart() { if (this.tank > 0.01) this.hiss.start(); else this.app.toast('Bình hết oxi — bấm “Đổi bình”'); }
  holdEnd() { this.hiss.stop(); if (this.lung > 0.15) sfx.whoosh(1 + this.lung, 0.12, 900, 250); }

  update(dt, holding) {
    const { w, h } = this.app.size;
    const flowing = holding && this.tank > 0.01;
    if (flowing) {
      this.tank = Math.max(0, this.tank - dt * 0.012);
      this.lung = Math.min(1, this.lung + dt / 4);
      this.spo2 = Math.min(100, this.spo2 + dt * 0.6);
      if (this.bottle) this.bubbles.emit(this.bottle.x, this.bottle.y + this.bottle.h * 0.4, this.bottle.w * 0.6, 2);
      if (Math.random() < 0.15) sfx.blip(rand(500, 900), 0.04, 0.03);
    } else {
      const was = this.lung;
      this.lung = Math.max(0, this.lung - dt / 3.5);
      if (was > 0.02 && Math.random() < 0.5) this.vapor.emit(w / 2 + rand(-30, 30), h * 0.9, { vx: rand(-20, 20), vy: -120, r: 10, grow: 40, life: 2, alpha: 0.35 * was, spread: 30 });
      this.spo2 = Math.max(95, this.spo2 - dt * 0.05);
    }
    // nhịp tim dịu xuống khi thở đều
    const calm = this.mode === 'guide' ? this.accuracy() / 100 : this.lung;
    const targetBpm = 84 - calm * 20 + Math.sin(performance.now() / 1300) * 2;
    this.bpm += (targetBpm - this.bpm) * dt * 0.3;

    // quả cầu
    let target = 0.15 + this.lung * 0.85;
    if (this.mode === 'guide') {
      const ph = PHASES[this.phase];
      this.phaseT += dt;
      const k = Math.min(1, this.phaseT / ph.dur);
      target = ph.key === 'in' ? 0.15 + k * 0.85 : ph.key === 'hold' ? 1 : ph.key === 'out' ? 1 - k * 0.85 : 0.15;
      this.score.push(holding === ph.wantHold ? 1 : 0);
      if (this.score.length > 60 * 32) this.score.shift();
      if (this.phaseT >= ph.dur) {
        this.phaseT = 0; this.phase = (this.phase + 1) % PHASES.length;
        if (this.phase === 0) { this.cycles++; this.app.floaters.add(`Vòng ${this.cycles} ✓`, w / 2, h * 0.3, { size: 22, color: '#b5f3ff' }); }
        sfx.blip(this.phase === 0 ? 660 : 520, 0.12, 0.06);
      }
    }
    this.orb += (target - this.orb) * Math.min(1, dt * 3);
    if (this.refillFx > 0) this.refillFx -= dt;
    this.vapor.update(dt);
    this.bubbles.update(dt, this.bottle ? this.bottle.y - this.bottle.h * 0.35 : -1e9);
  }

  draw(g, w, h) {
    const cx = w / 2, cy = h * 0.5;
    const R = Math.min(w, h) * 0.17;
    // bình oxi (trái)
    let th = Math.min(h * 0.5, 360);
    const tw = th * 0.3, gr0 = tw * 0.34;
    const tx = Math.max(80, cx - R * 2.6);
    const ty = Math.max(cy - th / 2 + 10, (w < 860 ? 150 : 250) + 44 + gr0);
    th = Math.max(120, Math.min(th, h - 190 - ty));
    this.drawTank(g, tx, ty, tw, th);
    // bình tạo ẩm
    const bx = tx + tw * 0.9 + 30, bh = th * 0.32, bw = bh * 0.55, by = ty + th * 0.28;
    this.bottle = { x: bx + bw / 2, y: by + bh / 2, w: bw, h: bh };
    this.drawBottle(g, bx, by, bw, bh);
    // ống dẫn
    g.strokeStyle = 'rgba(181,243,255,.35)'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(bx + bw / 2, by - 6);
    g.bezierCurveTo(bx + bw / 2, by - 90, cx - R * 1.4, cy + R * 1.8, cx, cy + R * 1.15); g.stroke();
    g.strokeStyle = 'rgba(181,243,255,.12)'; g.lineWidth = 14; g.stroke();

    // quả cầu thở
    const r = R * (0.55 + this.orb * 0.6);
    const glow = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2.2);
    glow.addColorStop(0, `rgba(58,215,255,${0.18 + this.lung * 0.25})`); glow.addColorStop(1, 'rgba(58,215,255,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, r * 2.2, 0, Math.PI * 2); g.fill();
    const og = g.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
    og.addColorStop(0, '#e9fcff'); og.addColorStop(0.35, '#7fe6ff'); og.addColorStop(1, '#0a6f8f');
    g.fillStyle = og; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(233,252,255,.5)'; g.lineWidth = 1.5;
    for (let i = 1; i <= 3; i++) { g.globalAlpha = 0.25 / i; g.beginPath(); g.arc(cx, cy, r + i * 16 * (0.5 + this.orb), 0, Math.PI * 2); g.stroke(); }
    g.globalAlpha = 1;

    // chữ trong quả cầu
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#03161c';
    if (this.mode === 'guide') {
      const ph = PHASES[this.phase];
      g.font = `800 ${Math.max(18, r * 0.28)}px ui-rounded, -apple-system, system-ui, sans-serif`;
      g.fillText(ph.label, cx, cy - r * 0.1);
      g.font = `700 ${Math.max(14, r * 0.18)}px ui-rounded, -apple-system, system-ui, sans-serif`;
      g.fillText(String(Math.ceil(ph.dur - this.phaseT)), cx, cy + r * 0.22);
    } else {
      g.font = `800 ${Math.max(16, r * 0.24)}px ui-rounded, -apple-system, system-ui, sans-serif`;
      g.fillText(this.app.holding ? 'Hít…' : this.lung > 0.05 ? 'Thở ra…' : 'O₂', cx, cy);
    }
    this.vapor.draw(g);
    this.bubbles.draw(g);
  }

  drawTank(g, x, y, w, h) {
    const tg = g.createLinearGradient(x, 0, x + w, 0);
    tg.addColorStop(0, '#0c5a52'); tg.addColorStop(0.35, '#27b39f'); tg.addColorStop(0.55, '#5fe0c8'); tg.addColorStop(1, '#0a3f39');
    g.fillStyle = tg;
    g.beginPath(); g.moveTo(x, y + w * 0.5); g.quadraticCurveTo(x, y, x + w / 2, y); g.quadraticCurveTo(x + w, y, x + w, y + w * 0.5);
    g.lineTo(x + w, y + h - 10); g.quadraticCurveTo(x + w, y + h, x + w - 10, y + h); g.lineTo(x + 10, y + h); g.quadraticCurveTo(x, y + h, x, y + h - 10); g.closePath(); g.fill();
    // nhãn
    g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(x + 4, y + h * 0.45, w - 8, h * 0.16);
    g.fillStyle = '#0a3f39'; g.font = `800 ${w * 0.22}px ui-rounded, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('O₂', x + w / 2, y + h * 0.53);
    // van + đồng hồ
    g.fillStyle = '#c9c4be'; g.fillRect(x + w * 0.35, y - 22, w * 0.3, 24);
    const gx = x + w / 2, gy = y - 44, gr = w * 0.34;
    g.fillStyle = '#efe9e2'; g.beginPath(); g.arc(gx, gy, gr, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#6b625b'; g.lineWidth = 3; g.stroke();
    g.strokeStyle = '#e24a3b'; g.lineWidth = 3; g.beginPath(); g.arc(gx, gy, gr - 6, Math.PI * 0.75, Math.PI * 0.95); g.stroke();
    const ang = Math.PI * 0.75 + Math.min(1.2, this.tank) / 1.2 * Math.PI * 1.5;
    g.strokeStyle = '#1a1714'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + Math.cos(ang) * (gr - 8), gy + Math.sin(ang) * (gr - 8)); g.stroke();
    if (this.refillFx > 0) {
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(120,255,220,${this.refillFx * 0.35})`; g.fillRect(x - 6, y - 6, w + 12, h + 12);
      g.globalCompositeOperation = 'source-over';
    }
  }

  drawBottle(g, x, y, w, h) {
    g.fillStyle = 'rgba(181,243,255,.08)'; g.strokeStyle = 'rgba(181,243,255,.45)'; g.lineWidth = 2;
    g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 10) : g.rect(x, y, w, h); g.fill(); g.stroke();
    g.fillStyle = 'rgba(58,215,255,.22)'; g.fillRect(x + 3, y + h * 0.35, w - 6, h * 0.62);
    g.fillStyle = '#c9c4be'; g.fillRect(x + w * 0.25, y - 10, w * 0.5, 12);
  }

  leave() { this.hiss.stop(); }
}
