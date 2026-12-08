// Bóng bay — góc nhìn thứ nhất. Miệng bóng ở môi (cạnh dưới giữa màn hình),
// thân bóng phồng dần về phía trước. Thổi quá căng là nổ; thả tay là bóng bay vèo đi.
import { P, S, tube, ink, grain, rand, clamp, comicText, FONT } from './art.js';

const SKINS = {
  rust: { base: P.rust, dark: S.rustDark, light: S.rustLight, hue: 8 },
  teal: { base: P.teal, dark: S.tealDark, light: S.tealLight, hue: 170 },
  gold: { base: P.gold, dark: S.goldDark, light: S.goldLight, hue: 45 },
  leather: { base: P.leather, dark: S.leatherDark, light: S.leatherLight, hue: 285 },
};
const SKIN_ORDER = ['rust', 'teal', 'gold', 'leather'];
const skinFromHue = (h) => {
  h = ((Number(h) || 0) % 360 + 360) % 360;
  if (h < 30 || h >= 330) return 'rust';
  if (h < 90) return 'gold';
  if (h < 270) return 'teal';
  return 'leather';
};
const LAUGHS = ['hí hí', 'khà khà', 'HA HA!', 'hô hô', 'hihi', 'ha!'];

/** thân bóng (đơn vị tuỳ ý: lw là độ dày nét theo cùng đơn vị) */
export function drawBody(g, x, y, rx, ry, skin, lw, rot = 0, strain = 0) {
  const c = SKINS[skin] || SKINS.rust;
  const shape = (gg) => {
    gg.moveTo(0, -ry);
    gg.bezierCurveTo(rx * 0.56, -ry, rx, -ry * 0.55, rx, -ry * 0.05);
    gg.bezierCurveTo(rx, ry * 0.5, rx * 0.42, ry * 0.92, 0, ry);
    gg.bezierCurveTo(-rx * 0.42, ry * 0.92, -rx, ry * 0.5, -rx, -ry * 0.05);
    gg.bezierCurveTo(-rx, -ry * 0.55, -rx * 0.56, -ry, 0, -ry);
    gg.closePath();
  };
  g.save();
  g.translate(x, y); g.rotate(rot);
  g.beginPath(); shape(g); g.fillStyle = c.base; g.fill();
  g.save(); g.beginPath(); shape(g); g.clip();
  // mảng tối cel shading (phía dưới phải)
  g.beginPath(); g.ellipse(rx * 0.32, ry * 0.25, rx * 0.95, ry * 0.95, 0, 0, Math.PI * 2);
  g.rect(rx * 2, -ry * 2, -rx * 4, ry * 4);
  g.fillStyle = c.dark; g.fill('evenodd');
  // mảng sáng (trên trái)
  g.beginPath(); g.ellipse(-rx * 0.28, -ry * 0.32, rx * 0.52, ry * 0.46, -0.4, 0, Math.PI * 2);
  g.fillStyle = c.light; g.fill();
  g.restore();
  grain(g, shape, 0.45);
  // điểm bóng
  g.beginPath(); g.ellipse(-rx * 0.42, -ry * 0.45, rx * 0.14, ry * 0.22, -0.5, 0, Math.PI * 2); g.fillStyle = P.cream; g.fill();
  g.beginPath(); g.arc(-rx * 0.2, -ry * 0.66, rx * 0.06, 0, Math.PI * 2); g.fill();
  g.beginPath(); shape(g); ink(g, lw);
  // vạch căng sắp nổ
  if (strain > 0.01) {
    g.globalAlpha = Math.min(1, strain);
    for (let i = 0; i < 6; i++) {
      const a = -2.6 + i * 0.75;
      const r0 = 1.08, r1 = 1.22;
      g.beginPath(); g.moveTo(Math.cos(a) * rx * r0, Math.sin(a) * ry * r0); g.lineTo(Math.cos(a) * rx * r1, Math.sin(a) * ry * r1);
      ink(g, lw * 0.8);
    }
    g.globalAlpha = 1;
  }
  g.restore();
}

export const balloon = {
  id: 'balloon',
  name: 'Bóng bay',
  verb: 'Thổi',
  hint: 'Giữ chuột lên bóng để thổi — căng quá là nổ! Nhấp đúp để thả bóng bay đi.',
  anchor: { x: 0.5, y: 1 },
  poses: {
    enter: { x: 0, y: 0.72, rot: 0.12, s: 1 },
    idle: { x: 0, y: 0, rot: 0, s: 1 },
    active: { x: 0, y: 0.02, rot: 0, s: 1.02 },
    exit: { x: 0, y: 0.95, rot: 0.15, s: 1 },
  },

  create(run, opts = {}) {
    const stage = run.stage;
    const sfx = run.sfx;
    const rubber = sfx.squeak();
    const air = sfx.loop({ type: 'bandpass', freq: 500, q: 2, gain: 0.16 });
    const st = {
      size: clamp(Number(opts.size) || 0.08, 0.05, 0.95),
      skin: opts.hue != null ? skinFromHue(opts.hue) : SKIN_ORDER[(Math.random() * 4) | 0],
      popAt: rand(0.9, 1.04),
      mode: 'blow',
      giggle: 0,
      gone: 0, // >0: bóng vừa nổ/bay, đếm ngược tới quả mới
      wob: 0,
      laughT: 0,
      from: opts.from || null,
    };

    const geo = () => {
      const s = st.size;
      const rx = 0.045 + s * 0.2;
      const ry = rx * 1.12;
      const cy = -(0.17 + s * 0.15) - ry * 0.55;
      return { rx, ry, cy, neckTop: cy + ry * 0.97 };
    };

    function newBalloon(size = 0.08, skin) {
      st.size = size; st.popAt = rand(0.9, 1.04); st.gone = 0; st.from = null;
      st.skin = skin || SKIN_ORDER[(SKIN_ORDER.indexOf(st.skin) + 1) % 4];
    }

    function pop() {
      const b = geo();
      const c = run.toScreen(0, b.cy);
      const R = b.rx * run.u;
      const col = SKINS[st.skin];
      stage.fx.debris.add(c.x, c.y, { n: 18, size: R * 0.14, color: [col.base, col.dark, col.light], speed: R * 4, gravity: 600, life: 1.6, flat: true, lw: 1.6 });
      stage.fx.debris.add(c.x, c.y, { n: 40, size: R * 0.05, color: [P.cream, P.gold, P.teal, P.rust], speed: R * 5, gravity: 260, life: 2.2, flutter: 120, lw: 1.2 });
      stage.fx.comics.add('burst', c.x, c.y, { text: 'BÙM!', size: Math.max(stage.h * 0.06, R * 0.7), fill: P.gold, color: P.rust, life: 1.2 });
      sfx.pop(); rubber.stop(); air.stop();
      st.size = 0; st.gone = 1.1;
      run.release();
      stage.toast('Nổ rồi!');
    }

    function letGo() {
      if (st.gone > 0 || st.size < 0.12) return;
      const b = geo();
      const c = run.toScreen(0, b.cy);
      const send = stage.hasTarget();
      stage.addVisitor(flyer(c.x, c.y, b.rx * run.u, st.skin, st.size, send));
      if (send) stage.sendToTarget({ kind: 'balloon', size: +st.size.toFixed(2), hue: SKINS[st.skin].hue });
      sfx.whoosh(1.2, 0.2, 2400, 600);
      st.size = 0; st.gone = 0.9;
    }

    return {
      canPress() { return st.gone <= 0; },
      onPress() { if (st.mode === 'blow') rubber.start(); else air.start(); },
      onRelease() { rubber.stop(); air.stop(); return 'idle'; },
      onState(s) { if (s === 'exit') { rubber.stop(); air.stop(); } },
      onGone() { rubber.stop(); air.stop(); },
      dblclick: letGo,

      update(dt) {
        const u = run.u;
        if (st.gone > 0) { st.gone -= dt; if (st.gone <= 0) newBalloon(); return; }
        st.wob = Math.max(0, st.wob - dt * 2);
        if (run.holding) {
          if (st.mode === 'blow') {
            st.size = Math.min(1.2, st.size + dt * 0.2 * (1.2 - st.size * 0.45));
            rubber.set(st.size);
            st.wob = 1;
            if (st.size >= st.popAt) pop();
          } else {
            const was = st.size;
            st.size = Math.max(0.05, st.size - dt * 0.22);
            if (was > 0.06) st.giggle = Math.min(1, st.giggle + dt * 0.35);
            air.set(0.5 + st.size, 300 + st.size * 600);
            if (st.size <= 0.05) { air.stop(); }
          }
        }
        // cười sặc sụa sau khi hút bóng
        st.giggle = Math.max(0, st.giggle - dt * 0.05);
        if (st.giggle > 0.25) {
          st.laughT -= dt;
          if (st.laughT <= 0) {
            stage.fx.comics.add('word', stage.w * rand(0.25, 0.75), stage.h * rand(0.5, 0.85), { text: LAUGHS[(Math.random() * LAUGHS.length) | 0], size: stage.h * rand(0.03, 0.05) * (0.6 + st.giggle), vy: -stage.h * 0.1, life: 1.6, color: [P.gold, P.cream, S.tealLight][(Math.random() * 3) | 0] });
            st.laughT = rand(0.25, 0.7) / (0.4 + st.giggle);
          }
        }
      },

      poseOffset() {
        const g = st.giggle;
        const w = st.wob;
        return { x: g > 0.05 ? Math.sin(run.t * 3.1) * 0.012 * g : 0, y: 0, rot: (g > 0.05 ? Math.sin(run.t * 2.3) * 0.05 * g : 0) + Math.sin(run.t * 22) * 0.006 * w, s: 0 };
      },

      draw(g) {
        // miệng bóng ở môi: vòng cao su cuộn rất gần mắt
        const neckNear = { x: 0.0, y: 0.13 };
        if (st.gone > 0 && st.size === 0) {
          // chỉ còn miệng bóng cao su xẹp
          drawNeck(g, neckNear, { x: 0.01, y: -0.06 }, 0.035, SKINS[st.skin]);
          return;
        }
        const b = geo();
        const strain = st.mode === 'blow' ? clamp((st.size / st.popAt - 0.82) / 0.18, 0, 1) : 0;
        const sq = st.wob * Math.sin(run.t * 26) * 0.012;
        drawBody(g, 0, b.cy, b.rx * (1 + sq), b.ry * (1 - sq), st.skin, 0.0065, 0, strain);
        drawNeck(g, neckNear, { x: 0, y: b.neckTop }, Math.max(0.012, b.rx * 0.2), SKINS[st.skin]);
        if (st.from) comicText(g, `từ ${st.from}`, 0, b.cy - b.ry - 0.035, 0.028, { fill: P.cream });
      },

      hit(x, y) {
        const b = geo();
        if (st.size > 0 && Math.hypot(x / b.rx, (y - b.cy) / b.ry) < 1.15) return true;
        return Math.abs(x) < 0.06 && y > b.neckTop && y < 0.2;
      },
      bounds() { return { x0: -0.4, y0: -0.9, x1: 0.4, y1: 0.25 }; },

      status() {
        if (run.holding) return { action: st.mode === 'blow' ? 'blow' : 'suck', level: st.mode === 'blow' ? st.size : st.giggle };
        return { action: st.giggle > 0.3 ? 'giggle' : 'idle', level: st.giggle };
      },
      meter() { return { label: st.mode === 'blow' ? 'Độ căng' : 'Độ phê', value: st.mode === 'blow' ? clamp(st.size / st.popAt, 0, 1) : st.giggle }; },
      actions() {
        return [
          { id: 'mode', label: st.mode === 'blow' ? 'Đang: Thổi' : 'Đang: Hút', on: st.mode === 'suck' },
          { id: 'letgo', label: stage.hasTarget() ? 'Chuyền đi' : 'Thả bay', enabled: st.size > 0.12 && st.gone <= 0 },
          { id: 'new', label: 'Bóng mới' },
        ];
      },
      action(id) {
        if (id === 'mode') st.mode = st.mode === 'blow' ? 'suck' : 'blow';
        if (id === 'letgo') letGo();
        if (id === 'new') newBalloon();
      },
      puff(dur = 1.2) { if (run.press()) setTimeout(() => run.release(), dur * 1000); },
    };
  },

  /** Người khác chuyền bóng: bóng bay lên từ cạnh dưới, bấm vào để bắt. */
  receive(stage, p, from) {
    const size = clamp(Number(p.size) || 0.5, 0.15, 1);
    const skin = skinFromHue(p.hue);
    const { w, h } = stage;
    const v = {
      x: rand(w * 0.2, w * 0.8), y: h + h * 0.25, t: 0, size, skin,
      R: h * (0.045 + size * 0.2) * 0.75,
      update(dt) { this.t += dt; this.y -= h * 0.075 * dt; this.x += Math.sin(this.t * 0.8) * h * 0.02 * dt; return this.y > -this.R * 4 && !this.caught; },
      draw(g) {
        // dây + thẻ tên
        const bx = this.x, by = this.y, R = this.R;
        g.beginPath(); g.moveTo(bx, by + R * 1.12);
        g.bezierCurveTo(bx + R * 0.3, by + R * 1.6, bx - R * 0.3, by + R * 2.1, bx + Math.sin(this.t * 2) * R * 0.2, by + R * 2.6);
        ink(g, 2);
        const tx = bx + Math.sin(this.t * 2) * R * 0.2, ty = by + R * 2.6;
        g.save(); g.translate(tx, ty); g.rotate(Math.sin(this.t * 1.7) * 0.15);
        g.font = `700 ${Math.max(12, h * 0.016)}px ${FONT}`;
        const label = `từ ${from.name}`;
        const tw = g.measureText(label).width + 18;
        g.beginPath(); g.roundRect(-tw / 2, 0, tw, h * 0.03, 4); g.fillStyle = P.cream; g.fill(); ink(g, 2);
        g.fillStyle = P.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 0, h * 0.015);
        g.restore();
        drawBody(g, bx, by, R, R * 1.12, skin, Math.max(2, R * 0.035), Math.sin(this.t * 1.1) * 0.08);
        g.beginPath(); g.moveTo(bx - R * 0.08, by + R * 1.12); g.lineTo(bx + R * 0.08, by + R * 1.12); g.lineTo(bx, by + R * 1.02); g.closePath();
        g.fillStyle = SKINS[skin].dark; g.fill(); ink(g, 2);
      },
      hit(x, y) { return Math.hypot(x - this.x, (y - this.y) / 1.12) < this.R * 1.15; },
      click() {
        this.caught = true;
        stage.sfx.ding();
        stage.useItem('balloon', { size, hue: SKINS[skin].hue, from: from.name });
        stage.toast(`Bắt được bóng của ${from.name}!`);
      },
    };
    stage.addVisitor(v);
    if (!stage.muted) stage.sfx.ding();
    stage.toast(`${from.name} chuyền cho bạn một quả bóng — bấm vào để bắt!`);
  },

  icon(g, s) {
    drawBody(g, s * 0.5, s * 0.4, s * 0.27, s * 0.3, 'rust', Math.max(2, s * 0.04));
    g.beginPath(); g.moveTo(s * 0.5, s * 0.7); g.bezierCurveTo(s * 0.58, s * 0.8, s * 0.42, s * 0.88, s * 0.52, s * 0.98);
    ink(g, Math.max(1.5, s * 0.03));
    g.beginPath(); g.moveTo(s * 0.45, s * 0.72); g.lineTo(s * 0.55, s * 0.72); g.lineTo(s * 0.5, s * 0.67); g.closePath();
    g.fillStyle = S.rustDark; g.fill(); ink(g, Math.max(1.5, s * 0.025));
  },
};

function drawNeck(g, near, far, farR, c) {
  const T = tube(near, 0.075, far, farR, 0.4);
  const Ti = tube(near, 0.075 * 1.12, far, farR * 1.18, 0.4);
  g.beginPath(); Ti.band(g, 0, 1, -1, 1, 10); g.fillStyle = P.ink; g.fill();
  g.beginPath(); T.band(g, 0, 1, -1, 1, 10); g.fillStyle = c.base; g.fill();
  g.beginPath(); T.band(g, 0, 1, 0.35, 1, 10); g.fillStyle = c.dark; g.fill();
  g.beginPath(); T.band(g, 0.05, 0.95, -0.85, -0.5, 6); g.fillStyle = c.light; g.fill();
  // vòng cuộn miệng bóng (rất gần mắt)
  g.beginPath(); T.band(g, 0, 0.12, -1, 1, 10); g.fillStyle = c.light; g.fill();
  g.beginPath(); T.arc(g, 0.12); ink(g, 0.006);
  grain(g, (gg) => T.band(gg, 0, 1, -1, 1, 8), 0.4);
}

/** Bóng thả tay: xì hơi bay loạn xạ rồi biến mất (vẽ trên lớp trước). */
function flyer(x, y, R, skin, size, sent) {
  let vx = rand(-1, 1) * R * 3, vy = -R * 6;
  return {
    x, y, R, t: 0, rot: 0, layer: 'front',
    update(dt, stage) {
      this.t += dt;
      const kick = Math.sin(this.t * 13) * R * 40;
      vx += (Math.cos(this.t * 7.3) * kick) * dt; vy += (Math.sin(this.t * 9.1) * kick - R * 6) * dt;
      vx *= 0.97; vy *= 0.97;
      this.x += vx * dt; this.y += vy * dt;
      this.rot = Math.atan2(vy, vx) + Math.PI / 2;
      this.R = Math.max(R * 0.25, this.R - R * 0.3 * dt);
      if (Math.random() < 0.3) stage.fx.sparks.burst(this.x, this.y, 1, { colors: [P.cream], speed: R, len: R * 0.3, life: 0.3 });
      const off = this.x < -R * 3 || this.x > stage.w + R * 3 || this.y < -R * 3 || this.y > stage.h + R * 3;
      return this.t < 4 && !off;
    },
    draw(g) {
      drawBody(g, this.x, this.y, this.R, this.R * 1.12, skin, Math.max(2, this.R * 0.04), this.rot + Math.PI);
      if (sent && this.t < 1.2) comicText(g, 'ĐI NÈ!', this.x, this.y - this.R * 1.6, Math.max(18, this.R * 0.4), { fill: P.gold });
    },
  };
}
