// Hệ hạt dùng chung: khói, bong bóng, confetti, chữ bay.
const rand = (a, b) => a + Math.random() * (b - a);

export function puffSprite(rgb = '238,232,226', size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = size / 2;
  // vài vòng lệch tâm để khói có "thớ" chứ không tròn trơn
  for (let i = 0; i < 5; i++) {
    const ox = r + rand(-r * 0.18, r * 0.18), oy = r + rand(-r * 0.18, r * 0.18);
    const gr = g.createRadialGradient(ox, oy, 0, ox, oy, r * rand(0.6, 0.95));
    gr.addColorStop(0, `rgba(${rgb},0.12)`);
    gr.addColorStop(0.5, `rgba(${rgb},0.045)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
  }
  return c;
}

export class Smoke {
  constructor(rgb, max = 1400) {
    this.sprites = [puffSprite(rgb), puffSprite(rgb), puffSprite(rgb)];
    this.p = []; this.max = max; this.t = 0;
  }
  emit(x, y, o = {}) {
    const n = o.n || 1;
    for (let i = 0; i < n; i++) {
      if (this.p.length >= this.max) this.p.shift();
      const life = (o.life || 4) * rand(0.75, 1.25);
      this.p.push({
        x: x + rand(-(o.jitter || 2), o.jitter || 2), y: y + rand(-(o.jitter || 2), o.jitter || 2),
        vx: (o.vx || 0) + rand(-(o.spread || 10), o.spread || 10),
        vy: (o.vy ?? -30) + rand(-(o.spread || 10), o.spread || 10),
        r: (o.r || 8) * rand(0.7, 1.3), grow: (o.grow || 20) * rand(0.7, 1.3),
        life, max: life, a: o.alpha ?? 0.8, drag: o.drag ?? 0.985, lift: o.lift ?? 14,
        seed: Math.random() * 1000, s: (Math.random() * 3) | 0, rot: rand(0, 6.28), vr: rand(-0.4, 0.4),
      });
    }
  }
  /** Ring khói: nhiều hạt xếp vòng, bay cùng nhau. */
  ring(x, y, vy = -140, radius = 22) {
    const n = 26;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.p.push({
        x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius * 0.38, vx: Math.cos(a) * 26, vy: vy + Math.sin(a) * 4,
        r: 9, grow: 9, life: 3.2, max: 3.2, a: 1.3, drag: 0.992, lift: 0, seed: i * 13, s: i % 3, rot: a, vr: 0, ring: true,
      });
    }
  }
  push(px, py, radius, force) {
    for (const q of this.p) {
      const dx = q.x - px, dy = q.y - py, d = Math.hypot(dx, dy);
      if (d < radius && d > 0.1) { const k = (1 - d / radius) * force; q.vx += (dx / d) * k; q.vy += (dy / d) * k; }
    }
  }
  update(dt, wind = 0) {
    this.t += dt;
    const p = this.p;
    for (let i = p.length - 1; i >= 0; i--) {
      const q = p[i];
      q.life -= dt;
      if (q.life <= 0) { p.splice(i, 1); continue; }
      const age = 1 - q.life / q.max;
      const curl = Math.sin(this.t * 1.3 + q.seed) * 18 * age + Math.sin(this.t * 0.7 + q.seed * 2) * 10;
      q.vx = q.vx * q.drag + (wind + curl * 0.6) * dt;
      q.vy = q.vy * q.drag - q.lift * dt;
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.r += q.grow * dt * (1 - age * 0.5);
      q.rot += q.vr * dt;
    }
  }
  draw(g, tint = 1) {
    for (const q of this.p) {
      const age = 1 - q.life / q.max;
      const fadeIn = Math.min(1, age * 8);
      const alpha = q.a * fadeIn * Math.pow(1 - age, 1.4) * tint;
      if (alpha <= 0.003) continue;
      g.globalAlpha = Math.min(1, alpha);
      const s = q.r * 2;
      g.save(); g.translate(q.x, q.y); g.rotate(q.rot);
      g.drawImage(this.sprites[q.s], -s / 2, -s / 2, s, s);
      g.restore();
    }
    g.globalAlpha = 1;
  }
  get density() { return this.p.length; }
}

export class Floaters {
  constructor() { this.items = []; }
  add(text, x, y, o = {}) {
    this.items.push({ text, x, y, vx: o.vx ?? rand(-20, 20), vy: o.vy ?? rand(-90, -50), life: o.life || 2.4, max: o.life || 2.4, size: o.size || 28, rot: rand(-0.3, 0.3), color: o.color || '#fff', font: o.font });
  }
  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const f = this.items[i]; f.life -= dt;
      if (f.life <= 0) { this.items.splice(i, 1); continue; }
      f.x += f.vx * dt; f.y += f.vy * dt; f.vy *= 0.99;
    }
  }
  draw(g) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const f of this.items) {
      const age = 1 - f.life / f.max;
      const sc = age < 0.15 ? 0.5 + (age / 0.15) * 0.6 : 1.1 - Math.min(0.1, (age - 0.15));
      g.globalAlpha = Math.min(1, f.life / (f.max * 0.4));
      g.save(); g.translate(f.x, f.y); g.rotate(f.rot); g.scale(sc, sc);
      g.font = `800 ${f.size}px ${f.font || 'ui-rounded, -apple-system, "Segoe UI", system-ui, sans-serif'}`;
      g.fillStyle = f.color; g.fillText(f.text, 0, 0);
      g.restore();
    }
    g.globalAlpha = 1;
  }
}

export class Confetti {
  constructor() { this.p = []; }
  burst(x, y, hue, n = 60) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), v = rand(150, 520);
      this.p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: rand(1, 2), w: rand(6, 16), h: rand(4, 9), rot: rand(0, 6), vr: rand(-12, 12), hue: hue + rand(-25, 25), l: rand(50, 70) });
    }
  }
  update(dt) {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i]; q.life -= dt;
      if (q.life <= 0) { this.p.splice(i, 1); continue; }
      q.vy += 600 * dt; q.vx *= 0.98; q.vy *= 0.98; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
    }
  }
  draw(g) {
    for (const q of this.p) {
      g.globalAlpha = Math.min(1, q.life * 2);
      g.save(); g.translate(q.x, q.y); g.rotate(q.rot);
      g.fillStyle = `hsl(${q.hue} 90% ${q.l}%)`; g.fillRect(-q.w / 2, -q.h / 2, q.w, q.h * Math.abs(Math.cos(q.rot * 0.7)));
      g.restore();
    }
    g.globalAlpha = 1;
  }
}

export class Bubbles {
  constructor() { this.p = []; }
  emit(x, y, w, n = 1, color = '180,240,255') {
    for (let i = 0; i < n; i++) this.p.push({ x: x + rand(-w / 2, w / 2), y, r: rand(1.5, 5), vy: rand(-70, -30), seed: Math.random() * 10, life: rand(0.8, 2), color });
  }
  update(dt, top = -Infinity) {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const b = this.p[i]; b.life -= dt; b.y += b.vy * dt; b.x += Math.sin(b.life * 8 + b.seed) * 12 * dt;
      if (b.life <= 0 || b.y < top) this.p.splice(i, 1);
    }
  }
  draw(g) {
    for (const b of this.p) {
      g.globalAlpha = Math.min(1, b.life * 1.5) * 0.8;
      g.strokeStyle = `rgba(${b.color},0.9)`; g.lineWidth = 1.2;
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.stroke();
      g.fillStyle = `rgba(${b.color},0.15)`; g.fill();
    }
    g.globalAlpha = 1;
  }
}

export { rand };
