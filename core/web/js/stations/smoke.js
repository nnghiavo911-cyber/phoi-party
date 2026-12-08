import { Smoke, rand } from '../fx.js';
import * as sfx from '../audio.js';

// Trạm Khói: rít điếu thuốc ảo, nhả khói, thổi vòng, thổi khói sang máy người khác.
export class SmokeStation {
  constructor(app) {
    this.app = app;
    this.id = 'smoke';
    this.title = 'Khói';
    this.hint = 'Giữ để rít, thả ra để nhả khói. Rít đầy rồi nhấp nhanh để thổi vòng.';
    this.smoke = new Smoke('236,230,224');
    this.lung = 0;
    this.burn = 1; // độ dài còn lại của điếu
    this.ember = 0.25;
    this.exhale = 0; // thời gian còn nhả
    this.exhaleAmt = 0;
    this.exhaleSend = false;
    this.inhaleLoop = new sfx.Loop({ type: 'bandpass', freq: 700, q: 1.2, gain: 0.18 });
    this.crackleT = 0;
    this.lighting = 0;
    this.puffs = 0;
  }

  stats() {
    return [
      { label: 'Điếu', value: Math.round(this.burn * 100), unit: '%' },
      { label: 'Hơi đã rít', value: this.puffs, unit: '' },
    ];
  }
  get secondary() { return { label: this.burn <= 0.02 ? '🔥 Châm điếu mới' : '🔥 Điếu mới', onClick: () => this.relight() }; }
  get send() {
    return { label: '💨 Thổi sang', enabled: this.lung > 0.08 && this.app.hasTarget(), onClick: () => this.blowAt() };
  }
  status() {
    if (this.app.holding) return { action: 'inhale', level: this.lung };
    if (this.exhale > 0) return { action: 'exhale', level: this.exhaleAmt };
    return { action: 'idle', level: this.lung };
  }

  relight() {
    this.burn = 1; this.lighting = 1.2; this.lung = Math.min(this.lung, 0.2);
    sfx.blip(260, 0.05, 0.2, 'square'); setTimeout(() => sfx.whoosh(0.4, 0.15, 3000, 900), 60);
  }

  holdStart() {
    if (this.burn <= 0.02) { this.app.toast('Hết điếu rồi — bấm “Châm điếu mới”'); return; }
    this.inhaleLoop.start();
  }
  holdEnd(dur) {
    this.inhaleLoop.stop();
    if (dur < 0.22 && this.lung > 0.12) { this.blowRing(); return; }
    if (this.lung > 0.04) this.startExhale(this.app.sendOnRelease);
  }

  startExhale(toTarget) {
    this.exhaleAmt = this.lung;
    this.exhale = 0.7 + this.lung * 2;
    this.exhaleSend = toTarget && this.app.hasTarget();
    sfx.whoosh(this.exhale, 0.25 + this.lung * 0.2);
    if (this.exhaleSend) this.app.sendToTarget({ kind: 'smoke', amount: +this.lung.toFixed(2) });
    this.lung = 0;
  }

  blowAt() { this.startExhale(true); }

  blowRing() {
    const { w, h } = this.app.size;
    this.smoke.ring(w / 2 + rand(-20, 20), h * 0.82, -150 - this.lung * 60, 18);
    this.lung = Math.max(0, this.lung - 0.12);
    sfx.whoosh(0.35, 0.18, 900, 400);
  }

  tipPos() {
    const { w, h } = this.app.size;
    const L = Math.min(380, w * 0.5);
    const len = 70 + (L - 70) * (0.12 + 0.88 * this.burn);
    const cx = w / 2 - L / 2, cy = h * 0.52;
    const a = -0.12;
    return { x: cx + Math.cos(a) * len, y: cy + Math.sin(a) * len, base: { x: cx, y: cy }, a, len, L };
  }

  update(dt, holding) {
    const tip = this.tipPos();
    if (this.lighting > 0) this.lighting -= dt;
    // rít
    if (holding && this.burn > 0.02) {
      this.lung = Math.min(1, this.lung + dt / 2.6);
      this.burn = Math.max(0, this.burn - dt * 0.018);
      this.ember += (1 - this.ember) * Math.min(1, dt * 6);
      this.inhaleLoop.set(0.6 + this.lung * 0.6, 600 + this.lung * 500);
      this.crackleT -= dt; if (this.crackleT <= 0) { sfx.crackle(2); this.crackleT = rand(0.08, 0.25); }
      // khói bị hút ngược vào đầu lọc
      if (Math.random() < 0.6) this.smoke.emit(tip.x, tip.y, { vx: -40, vy: -6, r: 3, grow: 6, life: 0.6, alpha: 0.5, spread: 6 });
      if (this.lung >= 1 && !this._full) { this._full = true; this.app.toast('Phổi đầy rồi! Thả ra đi 😮‍💨'); }
    } else {
      this._full = false;
      this.ember += (0.28 - this.ember) * Math.min(1, dt * 2);
      // khói nhang lững lờ từ đầu điếu
      if (this.burn > 0.02 && Math.random() < 0.55) this.smoke.emit(tip.x, tip.y - 4, { vx: rand(-4, 4), vy: -26, r: 2.5, grow: 10, life: 3.5, alpha: 0.45, spread: 3, lift: 6, drag: 0.99 });
    }
    if (holding && this._lastHold !== true) this.puffs++;
    this._lastHold = holding;

    // nhả khói
    if (this.exhale > 0) {
      const { w, h } = this.app.size;
      this.exhale -= dt;
      const k = Math.max(0, this.exhale) / (0.7 + this.exhaleAmt * 2);
      const power = 0.4 + this.exhaleAmt;
      const n = Math.ceil(3 * power * (0.3 + k));
      if (this.exhaleSend) {
        this.smoke.emit(w * 0.5, h * 0.92, { n, vx: 420 * power, vy: -120, spread: 80, r: 14, grow: 70, life: 2.4, alpha: 0.75, jitter: 30 });
      } else {
        this.smoke.emit(w * 0.5 + rand(-40, 40), h * 0.95, { n, vx: rand(-60, 60), vy: -260 * power - 90, spread: 110, r: 14, grow: 90, life: 3.8, alpha: 0.75, jitter: 40, lift: 10 });
      }
    }
    this.smoke.update(dt);
  }

  draw(g, w, h) {
    const tip = this.tipPos();
    // tro tàn lướt nhẹ phía sau
    this.smoke.draw(g, 1);

    const { base, a, len, L } = tip;
    const th = Math.max(16, L * 0.06);
    g.save();
    g.translate(base.x, base.y); g.rotate(a);
    // bóng đổ
    g.fillStyle = 'rgba(0,0,0,.35)'; g.filter = 'blur(10px)';
    g.fillRect(10, th * 0.9, len, th * 0.5); g.filter = 'none';
    // đầu lọc
    const filterL = Math.min(90, L * 0.25);
    const fg = g.createLinearGradient(0, -th / 2, 0, th / 2);
    fg.addColorStop(0, '#f0a65a'); fg.addColorStop(0.5, '#d27f34'); fg.addColorStop(1, '#9e5a20');
    g.fillStyle = fg; roundRect(g, 0, -th / 2, filterL, th, th * 0.25); g.fill();
    g.fillStyle = 'rgba(255,230,190,.35)';
    for (let i = 0; i < 40; i++) { const x = ((i * 37) % 100) / 100 * filterL, y = ((i * 53) % 100) / 100 * th - th / 2; g.fillRect(x, y, 1.6, 1.6); }
    g.fillStyle = '#e8c27a'; g.fillRect(filterL - 4, -th / 2, 3, th);
    // thân giấy
    const paperL = len - filterL;
    if (paperL > 0) {
      const pg = g.createLinearGradient(0, -th / 2, 0, th / 2);
      pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.55, '#ece8e3'); pg.addColorStop(1, '#bdb6ae');
      g.fillStyle = pg; g.fillRect(filterL, -th / 2, paperL, th);
      // tro
      const ash = Math.min(paperL, 6 + (this.burn < 1 ? 10 : 0));
      const ag = g.createLinearGradient(0, -th / 2, 0, th / 2);
      ag.addColorStop(0, '#8a8580'); ag.addColorStop(1, '#4b4743');
      g.fillStyle = ag; g.fillRect(len - ash, -th / 2, ash, th);
      // than hồng
      const e = this.ember * (0.85 + Math.random() * 0.15) + (this.lighting > 0 ? 0.6 : 0);
      const eg = g.createRadialGradient(len, 0, 0, len, 0, th * (1.2 + e * 2.2));
      eg.addColorStop(0, `rgba(255,${180 + e * 60 | 0},90,${0.9 * Math.min(1, e + 0.2)})`);
      eg.addColorStop(0.3, `rgba(255,90,20,${0.5 * e})`);
      eg.addColorStop(1, 'rgba(255,60,0,0)');
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = eg; g.beginPath(); g.arc(len, 0, th * (1.2 + e * 2.2), 0, Math.PI * 2); g.fill();
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = `rgb(255,${100 + e * 120 | 0},${40 + e * 40 | 0})`;
      g.fillRect(len - 3, -th / 2 + 2, 3, th - 4);
    }
    g.restore();

    if (this.lighting > 0) {
      const k = Math.min(1, this.lighting);
      g.globalCompositeOperation = 'lighter';
      const fx = tip.x + 8, fy = tip.y - 4;
      const fl = g.createRadialGradient(fx, fy, 0, fx, fy, 40);
      fl.addColorStop(0, `rgba(255,240,180,${0.9 * k})`); fl.addColorStop(0.4, `rgba(255,140,40,${0.5 * k})`); fl.addColorStop(1, 'rgba(255,80,0,0)');
      g.fillStyle = fl; g.beginPath(); g.ellipse(fx, fy - 10, 14, 34, 0, 0, Math.PI * 2); g.fill();
      g.globalCompositeOperation = 'source-over';
    }
  }

  leave() { this.inhaleLoop.stop(); }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h); g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
