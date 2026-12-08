import { Confetti, rand } from '../fx.js';
import * as sfx from '../audio.js';

const LAUGHS = ['ha', 'haha', 'hí hí', 'khà khà', 'hihi', '😂', '🤪', '🥴', 'hô hô'];

// Trạm Bóng: thổi bóng (coi chừng nổ), hút bóng cho cười lăn lộn, chuyền bóng sang người khác.
export class BalloonStation {
  constructor(app) {
    this.app = app;
    this.id = 'balloon';
    this.title = 'Bóng';
    this.hint = 'Chế độ Thổi: giữ để thổi — căng quá là nổ! Chế độ Hút: giữ để hút hơi trong bóng.';
    this.mode = 'blow';
    this.size = 0.08;
    this.hue = 330;
    this.popAt = rand(0.9, 1.06);
    this.popped = 0;
    this.giggle = 0;
    this.lung = 0;
    this.t = 0;
    this.flyOff = null;
    this.confetti = new Confetti();
    this.squeak = new sfx.Loop({ type: 'bandpass', freq: 500, q: 2, gain: 0.2 });
    this.rubber = new sfx.Squeak();
    this.laughT = 0;
    this.pops = 0;
    this.giftFrom = null;
  }

  controls(el) {
    el.innerHTML = `<div class="seg"><button data-m="blow">Thổi bóng</button><button data-m="suck">Hút bóng</button></div>`;
    const sync = () => el.querySelectorAll('button').forEach((b) => b.classList.toggle('is-on', b.dataset.m === this.mode));
    el.querySelectorAll('button').forEach((b) => b.onclick = () => { this.mode = b.dataset.m; sync(); this.app.refreshDock(); });
    sync();
    this._sync = sync;
  }

  stats() {
    return [
      { label: 'Độ căng', value: Math.round(this.size * 100), unit: '%' },
      { label: 'Độ phê', value: Math.round(this.giggle * 100), unit: '%' },
      { label: 'Bóng nổ', value: this.pops, unit: '' },
    ];
  }

  get secondary() { return { label: '🎈 Bóng mới', onClick: () => this.newBalloon() }; }
  get send() {
    return { label: '🎈 Chuyền', enabled: this.size > 0.15 && !this.popped && !this.flyOff && this.app.hasTarget(), onClick: () => this.passBalloon() };
  }
  status() {
    if (this.app.holding) return { action: this.mode === 'blow' ? 'blow' : 'suck', level: this.mode === 'blow' ? this.size : this.giggle };
    return { action: this.giggle > 0.3 ? 'giggle' : 'idle', level: this.giggle };
  }

  newBalloon(size = 0.08, hue = (this.hue + rand(60, 160)) % 360) {
    this.size = size; this.hue = hue; this.popped = 0; this.popAt = rand(0.9, 1.06); this.flyOff = null; this.giftFrom = null;
  }

  setMode(m) { this.mode = m; this._sync?.(); }

  passBalloon() {
    const { w, h } = this.app.size;
    this.app.sendToTarget({ kind: 'balloon', size: +this.size.toFixed(2), hue: Math.round(this.hue) });
    this.flyOff = { x: w / 2, y: h * 0.45, vx: 260, vy: -220, t: 0, size: this.size, hue: this.hue };
    this.size = 0; sfx.whoosh(0.6, 0.12, 2400, 800);
    setTimeout(() => this.newBalloon(), 1100);
  }

  holdStart() {
    if (this.popped || this.flyOff) return;
    if (this.mode === 'blow') this.rubber.start();
    else this.squeak.start();
  }
  holdEnd() { this.rubber.stop(); this.squeak.stop(); }

  pop() {
    const { w, h } = this.app.size;
    this.rubber.stop(); this.squeak.stop();
    this.confetti.burst(w / 2, h * 0.45, this.hue, 90);
    this.popped = 1; this.pops++;
    sfx.pop();
    this.app.shake(0.4);
    this.app.floaters.add('BÙM!', w / 2, h * 0.4, { size: 64, vy: -40, color: `hsl(${this.hue} 90% 70%)` });
    setTimeout(() => this.newBalloon(), 1200);
  }

  update(dt, holding) {
    const { w, h } = this.app.size;
    this.t += dt;
    if (!this.popped && !this.flyOff && holding) {
      if (this.mode === 'blow') {
        this.size = Math.min(1.2, this.size + dt * 0.22 * (1.1 - this.size * 0.4));
        this.rubber.set(this.size);
        if (this.size >= this.popAt) this.pop();
      } else if (this.size > 0.04) {
        const d = Math.min(this.size - 0.03, dt * 0.18);
        this.size -= d;
        this.lung = Math.min(1, this.lung + d * 2.2);
        this.giggle = Math.min(1, this.giggle + d * 1.6);
        this.squeak.set(1, 400 + this.size * 600);
      } else if (!this._emptyWarned) {
        this._emptyWarned = true; this.squeak.stop(); this.app.toast('Bóng xẹp lép rồi — lấy bóng mới đi 🎈');
      }
    }
    if (!holding) { this._emptyWarned = false; this.lung = Math.max(0, this.lung - dt * 0.5); }
    this.giggle = Math.max(0, this.giggle - dt * 0.05 * (holding ? 0 : 1));

    // hiệu ứng "phê": chữ cười bay lên
    if (this.giggle > 0.15) {
      this.laughT -= dt;
      if (this.laughT <= 0) {
        this.laughT = rand(0.15, 0.6) / (0.3 + this.giggle);
        this.app.floaters.add(LAUGHS[(Math.random() * LAUGHS.length) | 0], rand(w * 0.15, w * 0.85), rand(h * 0.4, h * 0.85),
          { size: 18 + this.giggle * 30, color: `hsl(${rand(0, 360)} 90% 75%)` });
      }
    }
    if (this.flyOff) { const f = this.flyOff; f.t += dt; f.vx += 120 * dt; f.x += f.vx * dt; f.y += f.vy * dt; if (f.t > 2) this.flyOff = null; }
    this.confetti.update(dt);
  }

  /** độ méo màn hình theo độ phê (app áp dụng) */
  get warp() { return this.giggle; }

  draw(g, w, h) {
    if (!this.popped && this.size > 0) drawBalloon(g, w / 2, h * 0.46, this.size, this.hue, this.t, this.size > 0.85 ? (this.size - 0.85) * 8 : 0, this.giftFrom);
    if (this.flyOff) drawBalloon(g, this.flyOff.x, this.flyOff.y, this.flyOff.size, this.flyOff.hue, this.t, 0);
    if (this.popped) {
      // mảnh cao su
      g.fillStyle = `hsl(${this.hue} 80% 50%)`;
      g.beginPath(); g.ellipse(w / 2, h * 0.46 + 60, 14, 6, 0.4, 0, Math.PI * 2); g.fill();
    }
    this.confetti.draw(g);
  }

  leave() { this.rubber.stop(); this.squeak.stop(); }
}

/** Vẽ một quả bóng bay (dùng cả cho bóng người khác chuyền sang). */
export function drawBalloon(g, x, y, size, hue, t = 0, tremble = 0, label = null) {
  const r = 26 + size * 150;
  const sx = 1 + Math.sin(t * 2) * 0.01, sy = 1.12;
  const jx = tremble ? rand(-tremble, tremble) * 3 : 0;
  x += jx + Math.sin(t * 1.3) * 3; y += Math.cos(t * 1.1) * 4;
  // dây
  g.strokeStyle = 'rgba(243,237,230,.55)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(x, y + r * sy + 8);
  for (let i = 1; i <= 12; i++) g.lineTo(x + Math.sin(t * 2 + i * 0.6) * (4 + i * 0.6), y + r * sy + 8 + i * 14);
  g.stroke();
  if (label) {
    g.font = '700 13px -apple-system, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const tw = g.measureText(label).width + 16, ly = y + r * sy + 8 + 12 * 14 + 14;
    g.fillStyle = 'rgba(23,21,19,.9)'; g.beginPath(); g.roundRect ? g.roundRect(x - tw / 2, ly - 12, tw, 24, 12) : g.rect(x - tw / 2, ly - 12, tw, 24); g.fill();
    g.fillStyle = '#f3ede6'; g.fillText(label, x, ly);
  }
  // nút buộc
  g.fillStyle = `hsl(${hue} 75% 42%)`;
  g.beginPath(); g.moveTo(x - 7, y + r * sy + 9); g.lineTo(x + 7, y + r * sy + 9); g.lineTo(x, y + r * sy - 3); g.closePath(); g.fill();
  // thân
  g.save(); g.translate(x, y); g.scale(sx, sy);
  const bg = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r * 1.05);
  bg.addColorStop(0, `hsl(${hue} 100% 86%)`); bg.addColorStop(0.35, `hsl(${hue} 85% 62%)`); bg.addColorStop(1, `hsl(${hue} 80% 30%)`);
  g.fillStyle = bg;
  g.beginPath(); g.moveTo(0, -r);
  g.bezierCurveTo(r * 0.95, -r, r * 1.02, r * 0.35, 0, r);
  g.bezierCurveTo(-r * 1.02, r * 0.35, -r * 0.95, -r, 0, -r); g.fill();
  // ánh sáng
  g.fillStyle = 'rgba(255,255,255,.55)';
  g.beginPath(); g.ellipse(-r * 0.38, -r * 0.45, r * 0.13, r * 0.26, -0.5, 0, Math.PI * 2); g.fill();
  g.restore();
  return r;
}
