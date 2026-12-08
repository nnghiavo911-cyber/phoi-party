// Hệ hạt dùng chung cho overlay (toạ độ màn hình, px). Tách khỏi chuyển động
// vật phẩm để chỉnh độc lập: mọi lớp nhận `k` (độ đậm hiệu ứng) khi vẽ.
import { P, S, FONT, rand, ink, comicBurst, comicText, hexA } from './art.js';

const TAU = Math.PI * 2;

// ------------------------------------------------------------------ khói dạng dải (khói nhang từ đầu điếu)
export class Wisps {
  constructor(rgb = '242,228,201') { this.rgb = rgb; this.ribbons = []; this.cur = null; this.t = 0; }
  emit(x, y, { w = 3, rise = 60, life = 3.4, sway = 1, drift = 0 } = {}) {
    let r = this.cur;
    if (!r || r.nodes.length > 90) { r = { nodes: [], seed: Math.random() * 100, sway }; this.ribbons.push(r); this.cur = r; }
    r.nodes.push({ x, y, vx: drift + rand(-5, 5), vy: -rise * rand(0.85, 1.15), age: 0, life: life * rand(0.85, 1.15), w });
  }
  cut() { this.cur = null; }
  push(px, py, radius, force) {
    for (const r of this.ribbons) for (const q of r.nodes) {
      const dx = q.x - px, dy = q.y - py, d = Math.hypot(dx, dy);
      if (d < radius && d > 0.1) { const k = (1 - d / radius) * force; q.vx += (dx / d) * k; q.vy += (dy / d) * k; }
    }
  }
  update(dt) {
    this.t += dt;
    for (let j = this.ribbons.length - 1; j >= 0; j--) {
      const r = this.ribbons[j];
      const ns = r.nodes;
      for (const q of ns) {
        q.age += dt;
        const a = q.age;
        q.vx += Math.sin(this.t * 1.4 + a * 2.6 + r.seed) * 46 * Math.min(1.8, a) * dt * r.sway;
        q.vx *= 0.986; q.vy *= 0.996; q.vy -= 5 * dt;
        q.x += q.vx * dt; q.y += q.vy * dt;
        q.w += dt * (0.8 + a * 1.1);
      }
      while (ns.length && ns[0].age > ns[0].life) ns.shift();
      if (!ns.length && r !== this.cur) this.ribbons.splice(j, 1);
    }
  }
  draw(g, k = 1) {
    if (k <= 0) return;
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const r of this.ribbons) {
      const ns = r.nodes;
      if (ns.length < 3) continue;
      const CH = 5;
      for (let i = 0; i < ns.length - 2; i += CH) {
        const end = Math.min(ns.length - 1, i + CH + 1);
        const mid = ns[Math.min(ns.length - 1, i + (CH >> 1))];
        const life = 1 - mid.age / mid.life;
        const fadeIn = Math.min(1, mid.age * 2.5);
        const a = Math.max(0, life) * fadeIn * k;
        if (a < 0.01) continue;
        g.beginPath();
        g.moveTo(ns[i].x, ns[i].y);
        for (let m = i + 1; m < end; m++) {
          const p = ns[m], q = ns[m + 1] || p;
          g.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
        }
        const w = mid.w;
        g.strokeStyle = `rgba(${this.rgb},${0.07 * a})`; g.lineWidth = w * 3.2; g.stroke();
        g.strokeStyle = `rgba(${this.rgb},${0.14 * a})`; g.lineWidth = w * 1.8; g.stroke();
        g.strokeStyle = `rgba(${this.rgb},${0.46 * a})`; g.lineWidth = w; g.stroke();
      }
    }
  }
  get count() { return this.ribbons.reduce((s, r) => s + r.nodes.length, 0); }
}

// ------------------------------------------------------------------ cụm khói (nhả khói, khói người khác thổi sang)
function puffSprite(rgb, size = 160) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = size / 2;
  for (let i = 0; i < 7; i++) {
    const ox = r + rand(-r * 0.22, r * 0.22), oy = r + rand(-r * 0.22, r * 0.22);
    const gr = g.createRadialGradient(ox, oy, 0, ox, oy, r * rand(0.55, 0.95));
    gr.addColorStop(0, `rgba(${rgb},0.15)`);
    gr.addColorStop(0.55, `rgba(${rgb},0.06)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
  }
  return c;
}

export class Puffs {
  constructor(rgb = '242,228,201', max = 900) {
    this.sprites = [puffSprite(rgb), puffSprite(rgb), puffSprite(rgb)];
    this.p = []; this.max = max; this.t = 0;
  }
  emit(x, y, o = {}) {
    const n = o.n || 1;
    for (let i = 0; i < n; i++) {
      if (this.p.length >= this.max) this.p.shift();
      const life = (o.life || 4) * rand(0.75, 1.25);
      const sp = o.spread ?? 10, j = o.jitter ?? 2;
      this.p.push({
        x: x + rand(-j, j), y: y + rand(-j, j),
        vx: (o.vx || 0) + rand(-sp, sp), vy: (o.vy ?? -30) + rand(-sp, sp),
        r: (o.r || 10) * rand(0.7, 1.3), grow: (o.grow || 30) * rand(0.7, 1.3),
        life, max: life, a: o.alpha ?? 0.8, drag: o.drag ?? 0.985, lift: o.lift ?? 12,
        seed: Math.random() * 1000, s: (Math.random() * 3) | 0, rot: rand(0, TAU), vr: rand(-0.35, 0.35),
      });
    }
  }
  ring(x, y, vy, radius) {
    const n = 30;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      this.p.push({
        x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius * 0.4, vx: Math.cos(a) * radius * 1.1, vy: vy + Math.sin(a) * 4,
        r: radius * 0.42, grow: radius * 0.38, life: 3.2, max: 3.2, a: 1.4, drag: 0.992, lift: 0, seed: i * 13, s: i % 3, rot: a, vr: 0,
      });
    }
  }
  push(px, py, radius, force) {
    for (const q of this.p) {
      const dx = q.x - px, dy = q.y - py, d = Math.hypot(dx, dy);
      if (d < radius && d > 0.1) { const k = (1 - d / radius) * force; q.vx += (dx / d) * k; q.vy += (dy / d) * k; }
    }
  }
  update(dt) {
    this.t += dt;
    const p = this.p;
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i];
      q.life -= dt;
      if (q.life <= 0) { p.splice(i, 1); continue; }
      const age = 1 - q.life / q.max;
      const curl = Math.sin(this.t * 1.3 + q.seed) * 18 * age + Math.sin(this.t * 0.7 + q.seed * 2) * 10;
      q.vx = q.vx * q.drag + curl * 0.6 * dt;
      q.vy = q.vy * q.drag - q.lift * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.r += q.grow * dt * (1 - age * 0.5);
      q.rot += q.vr * dt;
    }
  }
  draw(g, k = 1) {
    if (k <= 0) return;
    for (const q of this.p) {
      const age = 1 - q.life / q.max;
      const alpha = q.a * Math.min(1, age * 8) * Math.pow(1 - age, 1.4) * k;
      if (alpha <= 0.004) continue;
      g.globalAlpha = Math.min(1, alpha);
      const s = q.r * 2;
      g.save(); g.translate(q.x, q.y); g.rotate(q.rot);
      g.drawImage(this.sprites[q.s], -s / 2, -s / 2, s, s);
      g.restore();
    }
    g.globalAlpha = 1;
  }
  get count() { return this.p.length; }
}

// ------------------------------------------------------------------ tia lửa, tàn tro, confetti, bong bóng
export class Sparks {
  constructor() { this.p = []; }
  burst(x, y, n, { speed = 160, life = 0.35, len = 10, colors = [S.emberHot, P.gold, S.ember], dir = null, spread = Math.PI } = {}) {
    for (let i = 0; i < n; i++) {
      const a = dir == null ? rand(0, TAU) : dir + rand(-spread, spread);
      const v = speed * rand(0.5, 1.2);
      this.p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * rand(0.6, 1.3), max: life, len: len * rand(0.6, 1.3), c: colors[(Math.random() * colors.length) | 0] });
    }
  }
  update(dt) {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i]; q.life -= dt;
      if (q.life <= 0) { this.p.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.94; q.vy = q.vy * 0.94 + 40 * dt;
    }
  }
  draw(g) {
    g.lineCap = 'round';
    for (const q of this.p) {
      const a = Math.max(0, q.life / q.max);
      const sp = Math.hypot(q.vx, q.vy) || 1;
      g.globalAlpha = Math.min(1, a * 1.4);
      g.strokeStyle = q.c; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - (q.vx / sp) * q.len * a, q.y - (q.vy / sp) * q.len * a); g.stroke();
    }
    g.globalAlpha = 1;
  }
  get count() { return this.p.length; }
}

/** Mảnh rơi (tàn tro, mảnh cao su của bóng nổ, confetti) — có viền mực. */
export class Debris {
  constructor() { this.p = []; }
  add(x, y, o = {}) {
    const n = o.n || 1;
    for (let i = 0; i < n; i++) {
      const a = o.dir == null ? rand(0, TAU) : o.dir + rand(-(o.spread ?? 0.6), o.spread ?? 0.6);
      const v = (o.speed ?? 80) * rand(0.4, 1.2);
      const sz = (o.size || 6) * rand(0.6, 1.4);
      const pts = [];
      const m = 4 + ((Math.random() * 3) | 0);
      for (let j = 0; j < m; j++) { const aa = (j / m) * TAU; const rr = sz * rand(0.55, 1); pts.push([Math.cos(aa) * rr * (o.flat ? 1.8 : 1), Math.sin(aa) * rr]); }
      this.p.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.gravity ?? 420, life: (o.life || 1.6) * rand(0.8, 1.2), max: o.life || 1.6,
        rot: rand(0, TAU), vr: rand(-8, 8), pts, c: Array.isArray(o.color) ? o.color[(Math.random() * o.color.length) | 0] : (o.color || S.ash),
        flutter: o.flutter || 0, lw: o.lw ?? 1.6,
      });
    }
  }
  update(dt) {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i]; q.life -= dt;
      if (q.life <= 0) { this.p.splice(i, 1); continue; }
      q.vy += q.g * dt; q.vx *= 0.985; q.vy *= q.flutter ? 0.94 : 0.99;
      if (q.flutter) q.vx += Math.sin(q.life * 9 + q.rot) * q.flutter * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
    }
  }
  draw(g) {
    for (const q of this.p) {
      g.globalAlpha = Math.min(1, (q.life / q.max) * 2.5);
      g.save(); g.translate(q.x, q.y); g.rotate(q.rot);
      g.beginPath();
      q.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fillStyle = q.c; g.fill();
      if (q.lw) ink(g, q.lw);
      g.restore();
    }
    g.globalAlpha = 1;
  }
  get count() { return this.p.length; }
}

export class Bubbles {
  constructor() { this.p = []; }
  emit(x, y, w, n = 1, o = {}) {
    for (let i = 0; i < n; i++) this.p.push({ x: x + rand(-w / 2, w / 2), y, r: rand(o.min || 2, o.max || 6), vy: -rand(o.vmin || 40, o.vmax || 90), seed: Math.random() * 10, life: rand(o.lmin || 0.8, o.lmax || 2), max: 2, top: o.top ?? -Infinity });
  }
  update(dt) {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const b = this.p[i]; b.life -= dt; b.y += b.vy * dt; b.x += Math.sin(b.life * 7 + b.seed) * 14 * dt;
      if (b.life <= 0 || b.y < b.top) this.p.splice(i, 1);
    }
  }
  draw(g) {
    for (const b of this.p) {
      g.globalAlpha = Math.min(1, b.life * 1.6);
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU);
      g.fillStyle = hexA(S.tealLight, 0.35); g.fill();
      ink(g, Math.max(1.2, b.r * 0.28));
      g.beginPath(); g.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.28, 0, TAU);
      g.fillStyle = P.cream; g.fill();
    }
    g.globalAlpha = 1;
  }
  get count() { return this.p.length; }
}

// ------------------------------------------------------------------ chữ/biểu tượng comic bật lên
export class Comics {
  constructor() { this.p = []; }
  /** kind: 'burst' (nổ sao + chữ), 'word' (chữ bay lên), 'heart', 'star' */
  add(kind, x, y, o = {}) {
    this.p.push({ kind, x, y, text: o.text || '', size: o.size || 40, life: o.life || 1.4, max: o.life || 1.4, rot: o.rot ?? rand(-0.18, 0.18), vy: o.vy ?? -40, vx: o.vx ?? 0, fill: o.fill || P.gold, color: o.color || P.cream, spin: o.spin ?? 0 });
  }
  update(dt) {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i]; q.life -= dt;
      if (q.life <= 0) { this.p.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.vy *= 0.97; q.rot += q.spin * dt;
    }
  }
  draw(g) {
    for (const q of this.p) {
      const age = 1 - q.life / q.max;
      const pop = age < 0.12 ? 0.3 + (age / 0.12) * 0.85 : age < 0.2 ? 1.15 - ((age - 0.12) / 0.08) * 0.15 : 1;
      g.globalAlpha = Math.min(1, q.life / (q.max * 0.3));
      g.save(); g.translate(q.x, q.y); g.scale(pop, pop);
      if (q.kind === 'burst') {
        comicBurst(g, 0, 0, q.size, 11, q.fill, q.rot);
        comicText(g, q.text, 0, 2, q.size * 0.62, { fill: q.color, rot: q.rot });
      } else if (q.kind === 'heart') {
        heart(g, q.size, q.rot);
      } else if (q.kind === 'star') {
        star(g, q.size, q.rot, q.fill);
      } else {
        comicText(g, q.text, 0, 0, q.size, { fill: q.color, rot: q.rot });
      }
      g.restore();
    }
    g.globalAlpha = 1;
  }
  get count() { return this.p.length; }
}

function heart(g, s, rot) {
  g.save(); g.rotate(rot); g.scale(s / 40, s / 40);
  g.beginPath();
  g.moveTo(0, 14);
  g.bezierCurveTo(-26, -2, -20, -24, 0, -10);
  g.bezierCurveTo(20, -24, 26, -2, 0, 14);
  g.closePath();
  g.fillStyle = P.rust; g.fill();
  ink(g, 3.2);
  g.beginPath(); g.ellipse(-9, -9, 4, 2.5, -0.6, 0, TAU); g.fillStyle = S.rustLight; g.fill();
  g.restore();
}

function star(g, s, rot, fill) {
  g.save(); g.rotate(rot);
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU;
    const r = i % 2 ? s * 0.42 : s;
    i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fillStyle = fill; g.fill();
  ink(g, Math.max(1.6, s * 0.12));
  g.restore();
}

export { FONT };
