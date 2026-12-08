// Điếu thuốc — góc nhìn thứ nhất (POV kiểu game FPS).
// Đầu lọc to, gần mắt, lấn ra ngoài cạnh dưới phải; đầu cháy hướng về giữa màn hình.
import { P, S, tube, ink, grain, rand, clamp, hexA } from './art.js';

const TF = 0.31; // phần đầu lọc (theo tham số t dọc thân)
const BAND = 0.02; // giấy viền vàng
const GEO = { P0: { x: 0.2, y: 0.2 }, R0: 0.1, P1: { x: -0.29, y: -0.5 }, R1: 0.04 };

// đốm bần trên đầu lọc: (t, k, cỡ) cố định để không nhấp nháy
const CORK = Array.from({ length: 70 }, (_, i) => {
  const a = Math.sin(i * 12.9898) * 43758.5453;
  const b = Math.sin(i * 78.233) * 12543.123;
  const fr = (x) => x - Math.floor(x);
  return { t: 0.02 + fr(a) * (TF - 0.04), k: -0.92 + fr(b) * 1.84, s: 0.035 + fr(a * 1.7) * 0.06, dark: fr(b * 3.1) > 0.55 };
});
const CRACKS = [0.25, 0.55, 0.8].map((f, i) => ({ f, k0: -0.6 + i * 0.25, k1: 0.1 + i * 0.25 }));

export const cigarette = {
  id: 'smoke',
  name: 'Điếu thuốc',
  verb: 'Rít',
  hint: 'Giữ chuột lên điếu để rít, thả ra để nhả khói. Nhấp nhanh khi phổi đầy để thổi vòng khói.',
  anchor: { x: 0.62, y: 1 },
  poses: {
    enter: { x: 0.06, y: 0.72, rot: 0.2, s: 1 },
    idle: { x: 0, y: 0, rot: 0, s: 1 },
    active: { x: 0.014, y: 0.034, rot: -0.028, s: 1.055 },
    exit: { x: 0.07, y: 0.86, rot: 0.22, s: 1 },
  },

  create(run, opts = {}) {
    const T = tube(GEO.P0, GEO.R0, GEO.P1, GEO.R1);
    const Tink = tube(GEO.P0, GEO.R0 * 1.085, GEO.P1, GEO.R1 * 1.1);
    const stage = run.stage;
    const sfx = run.sfx;
    const inhale = sfx.loop({ type: 'bandpass', freq: 700, q: 1.2, gain: 0.16 });

    const st = {
      burn: 1, // độ dài phần giấy còn lại (1 = điếu mới)
      ash: 0.06,
      ember: 0.3,
      lung: 0,
      exhale: 0, exhaleMax: 1, exhaleAmt: 0, exhaleSend: false,
      lighting: opts.fresh === false ? 0 : 1.1,
      crackleT: 0, sparkT: 0,
      puffs: 0,
      out: false,
    };
    if (st.lighting) setTimeout(() => { sfx.blip(260, 0.05, 0.18, 'square'); sfx.whoosh(0.45, 0.14, 3200, 900); }, 380);

    const tEnd = () => TF + BAND + (1 - TF - BAND) * (0.04 + 0.96 * st.burn);
    const tipLocal = () => { const c = T.at(tEnd()); return { x: c.x - T.d.x * c.r * 0.1, y: c.y - T.d.y * c.r * 0.1, r: c.r }; };
    const tipScreen = () => { const p = tipLocal(); const s = run.toScreen(p.x, p.y); return { ...s, r: p.r * run.u }; };
    const mouth = () => ({ x: stage.w * 0.5, y: stage.h * 1.03 });

    function startExhale(send) {
      st.exhaleAmt = st.lung;
      st.exhaleMax = st.exhale = 0.8 + st.lung * 2.2;
      st.exhaleSend = !!send;
      sfx.whoosh(st.exhale, 0.22 + st.lung * 0.2);
      if (send) stage.sendToTarget({ kind: 'smoke', amount: +st.lung.toFixed(2) });
      st.lung = 0;
      if (st.ash > 0.07 && Math.random() < 0.7) flickAsh();
    }

    function blowRing() {
      const u = run.u;
      stage.fx.front.ring(stage.w * 0.5 + rand(-u * 0.02, u * 0.02), stage.h * 0.9, -u * 0.2 - st.lung * u * 0.08, u * 0.028);
      st.lung = Math.max(0, st.lung - 0.14);
      sfx.whoosh(0.35, 0.16, 900, 400);
    }

    function flickAsh() {
      const tip = tipScreen();
      stage.fx.debris.add(tip.x, tip.y, { n: 5 + ((st.ash * 60) | 0), size: tip.r * 0.35, color: [S.ash, S.ashLight, S.ashDark], speed: 40, dir: Math.PI / 2, spread: 1.2, gravity: 520, life: 1.6, flutter: 60, lw: 1.2 });
      st.ash = 0.008;
    }

    function relight() {
      st.burn = 1; st.ash = 0.06; st.out = false; st.lighting = 1.1; st.lung = Math.min(st.lung, 0.2);
      sfx.blip(260, 0.05, 0.18, 'square'); setTimeout(() => sfx.whoosh(0.45, 0.14, 3200, 900), 60);
      stage.toast('Châm điếu mới');
    }

    return {
      canPress() {
        if (st.out) { stage.toast('Hết điếu rồi — bấm “Điếu mới” trên bảng chọn'); return false; }
        return true;
      },
      onPress() { inhale.start(); st.puffs++; },
      onRelease(dur, silent) {
        inhale.stop();
        if (silent) return 'idle';
        if (dur < 0.22 && st.lung > 0.15) { blowRing(); return 'effect'; }
        if (st.lung > 0.04) startExhale(stage.hasTarget());
        return 'effect';
      },
      effectDone() { return st.exhale <= 0; },
      onState(s) { if (s === 'exit') inhale.stop(); },
      onGone() { inhale.stop(); },

      update(dt) {
        const u = run.u;
        const holding = run.holding;
        if (st.lighting > 0) st.lighting -= dt;
        const tip = tipScreen();

        if (holding && !st.out) {
          st.lung = Math.min(1, st.lung + dt / 2.4);
          const db = dt * 0.032;
          st.burn = Math.max(0, st.burn - db);
          st.ash = Math.min(0.14, st.ash + db * (1 - TF) * 0.9);
          st.ember += (1 - st.ember) * Math.min(1, dt * 7);
          inhale.set(0.6 + st.lung * 0.7, 600 + st.lung * 520);
          st.crackleT -= dt;
          if (st.crackleT <= 0) { sfx.crackle(2); st.crackleT = rand(0.07, 0.22); }
          st.sparkT -= dt;
          if (st.sparkT <= 0) {
            stage.fx.sparks.burst(tip.x, tip.y, 2, { speed: u * 0.16, len: u * 0.014, life: 0.32 });
            st.sparkT = rand(0.05, 0.14);
          }
          // khói bị hút ngược vào điếu
          if (Math.random() < 0.5) stage.fx.back.emit(tip.x, tip.y, { vx: u * 0.05, vy: u * 0.04, r: u * 0.004, grow: u * 0.01, life: 0.5, alpha: 0.45, spread: u * 0.01 });
          if (st.lung >= 1 && !st._full) { st._full = true; stage.toast('Phổi đầy rồi — thả ra đi!'); }
        } else {
          st._full = false;
          st.burn = Math.max(0, st.burn - dt * 0.0012);
          st.ember += ((st.out ? 0 : 0.32) - st.ember) * Math.min(1, dt * 2.2);
          // khói nhang lững lờ từ đầu điếu
          if (!st.out && run.state !== 'exit') {
            stage.fx.wisps.emit(tip.x, tip.y - tip.r * 0.4, { w: u * 0.004, rise: u * 0.1, life: 3.8, drift: u * 0.004 });
          }
        }
        if (st.burn <= 0 && !st.out) { st.out = true; stage.toast('Hết điếu — bấm “Điếu mới”'); stage.fx.wisps.cut(); inhale.stop(); }
        if (st.ash > 0.12) flickAsh();

        // nhả khói từ miệng (ngoài cạnh dưới, giữa màn hình) bay lên desktop
        if (st.exhale > 0) {
          st.exhale -= dt;
          const k = Math.max(0, st.exhale) / st.exhaleMax;
          const power = 0.45 + st.exhaleAmt;
          const m = mouth();
          const n = Math.random() < 0.5 + k * 0.5 ? Math.ceil(1.6 * power * (0.3 + k)) : 0;
          if (st.exhaleSend) {
            stage.fx.front.emit(m.x - u * 0.05, m.y - u * 0.05, { n, vx: u * 0.55 * power, vy: -u * 0.22, spread: u * 0.09, r: u * 0.02, grow: u * 0.08, life: 2.6, alpha: 0.36, jitter: u * 0.04 });
          } else {
            stage.fx.front.emit(m.x + rand(-u * 0.05, u * 0.05), m.y, { n, vx: rand(-u * 0.06, u * 0.06), vy: -u * 0.36 * power - u * 0.1, spread: u * 0.12, r: u * 0.02, grow: u * 0.1, life: 3.4, alpha: 0.34, jitter: u * 0.05, lift: u * 0.012 });
          }
        }
      },

      poseOffset() {
        // giật nhẹ khi rít mạnh
        if (!run.holding) return null;
        return { x: 0, y: Math.sin(run.t * 31) * 0.0008, rot: 0, s: 0 };
      },

      draw(g) {
        const te = tEnd();
        const ta = Math.max(TF + BAND + 0.004, te - st.ash);
        const lw = (t) => T.R(t) * 0.075;
        const em = clamp(st.ember * (0.88 + Math.random() * 0.12) + (st.lighting > 0 ? 0.5 : 0), 0, 1.4);

        // 1. viền mực ngoài (ống phóng to tô mực) — dày ở gần, mảnh ở xa như nét vẽ tay
        g.beginPath(); Tink.band(g, 0, te, -1, 1, 16); g.fillStyle = P.ink; g.fill();
        g.beginPath(); Tink.cap(g, te); g.fill();

        // 2. đầu lọc (bần) — mảng vàng mù tạt, bóng nâu da
        const fill = (t0, t1, k0, k1, c) => { g.beginPath(); T.band(g, t0, t1, k0, k1, 12); g.fillStyle = c; g.fill(); };
        fill(0, TF, -1, 1, P.gold);
        fill(0, TF, 0.3, 0.72, S.goldDark);
        fill(0, TF, 0.72, 1, P.leather);
        fill(0, TF, -0.93, -0.5, S.goldLight);
        for (const c of CORK) {
          const p = T.point(c.t, c.k);
          const rr = p.r * c.s;
          g.beginPath();
          g.ellipse(p.x, p.y, rr, rr * 0.7, Math.atan2(T.d.y, T.d.x), 0, Math.PI * 2);
          g.fillStyle = c.dark ? hexA(S.leatherDark, 0.75) : hexA(S.goldDark, 0.8);
          g.fill();
        }
        // vệt sáng dọc
        g.beginPath(); T.band(g, 0.0, TF - 0.01, -0.78, -0.66, 4); g.fillStyle = hexA(P.cream, 0.55); g.fill();

        // 3. giấy viền (băng vàng + chỉ đỏ)
        fill(TF, TF + BAND, -1, 1, P.cream);
        fill(TF, TF + BAND, 0.45, 1, S.creamShade);
        fill(TF + BAND * 0.32, TF + BAND * 0.68, -1, 1, P.gold);
        fill(TF + BAND * 0.32, TF + BAND * 0.68, 0.45, 1, S.goldDark);

        // 4. thân giấy kem
        if (ta > TF + BAND) {
          fill(TF + BAND, ta, -1, 1, P.cream);
          fill(TF + BAND, ta, -0.95, -0.52, S.creamLight);
          fill(TF + BAND, ta, 0.36, 0.74, S.creamShade);
          fill(TF + BAND, ta, 0.74, 1, S.creamDeep);
          // đường dán giấy + vạch in mảnh
          g.beginPath();
          const a0 = T.point(TF + BAND + 0.01, 0.2), a1 = T.point(ta - 0.004, 0.2);
          g.moveTo(a0.x, a0.y); g.lineTo(a1.x, a1.y);
          ink(g, T.R(ta) * 0.03, hexA(P.ink, 0.18));
          g.beginPath(); T.arc(g, TF + BAND + 0.018, -0.98, 0.98);
          ink(g, T.R(TF + BAND) * 0.035, hexA(P.rust, 0.85));
        }

        // 5. tàn tro (mép lởm chởm)
        if (te - ta > 0.002) {
          fill(ta, te, -1, 1, S.ash);
          fill(ta, te, -0.9, -0.42, S.ashLight);
          fill(ta, te, 0.4, 1, S.ashDark);
          for (const c of CRACKS) {
            const t = ta + (te - ta) * c.f;
            g.beginPath(); T.arc(g, t, c.k0, c.k1);
            ink(g, T.R(t) * 0.04, hexA(P.ink, 0.55));
          }
        }

        // 6. vòng than hồng + mặt đầu điếu
        const tr = T.R(te);
        fill(Math.max(ta, te - 0.008), te, -1, 1, em > 0.05 ? P.rust : S.ashDark);
        g.beginPath(); T.cap(g, te, 1); g.fillStyle = S.ashDark; g.fill();
        g.beginPath(); T.cap(g, te, 0.78);
        const cTip = T.at(te);
        if (em > 0.05) {
          const gr = g.createRadialGradient(cTip.x, cTip.y, 0, cTip.x, cTip.y, tr);
          gr.addColorStop(0, em > 0.7 ? S.emberHot : S.ember);
          gr.addColorStop(0.55, P.rust);
          gr.addColorStop(1, S.rustDark);
          g.fillStyle = gr;
        } else g.fillStyle = S.ash;
        g.fill();
        // đốm tro xám trên mặt than
        g.beginPath(); T.cap(g, te, 0.36); g.fillStyle = hexA(S.ashLight, 0.75 - Math.min(0.6, em * 0.5)); g.fill();

        // 7. nét mực trong: các vòng chia phần
        g.beginPath(); T.arc(g, TF); ink(g, lw(TF));
        g.beginPath(); T.arc(g, TF + BAND); ink(g, lw(TF + BAND) * 0.8);
        if (te - ta > 0.002) { g.beginPath(); T.arc(g, ta, -1, 1, T.R(ta) * 0.08, 3.1); ink(g, lw(ta) * 0.9); }
        g.beginPath(); T.cap(g, te); ink(g, lw(te) * 0.9);

        // 8. grain phủ toàn thân
        grain(g, (gg) => { T.band(gg, 0, te, -1, 1, 12); }, 0.5);

        // 9. quầng sáng than hồng (cộng sáng)
        if (em > 0.05) {
          g.save();
          g.globalCompositeOperation = 'lighter';
          const R = tr * (1.4 + em * 2.6);
          const gl = g.createRadialGradient(cTip.x, cTip.y, 0, cTip.x, cTip.y, R);
          gl.addColorStop(0, `rgba(255,190,110,${0.55 * Math.min(1, em)})`);
          gl.addColorStop(0.35, `rgba(220,90,40,${0.28 * em})`);
          gl.addColorStop(1, 'rgba(185,67,50,0)');
          g.fillStyle = gl; g.beginPath(); g.arc(cTip.x, cTip.y, R, 0, Math.PI * 2); g.fill();
          g.restore();
        }

        // 10. lửa bật lửa khi châm
        if (st.lighting > 0) drawFlame(g, cTip.x - T.d.x * tr * 0.2, cTip.y - tr * 0.3, tr * 2.4, Math.min(1, st.lighting * 1.4), run.t);
      },

      hit(x, y) {
        const te = tEnd();
        for (let i = 0; i <= 24; i++) {
          const t = (i / 24) * te;
          const c = T.at(t);
          if (Math.hypot(x - c.x, y - c.y) < c.r * 1.35) return true;
        }
        return false;
      },
      bounds() { return { x0: -0.42, y0: -0.66, x1: 0.36, y1: 0.36 }; },

      status() {
        if (run.holding) return { action: 'inhale', level: st.lung };
        if (st.exhale > 0) return { action: 'exhale', level: st.exhaleAmt };
        return { action: 'idle', level: st.lung };
      },
      meter() { return { label: 'Điếu', value: st.burn, lung: st.lung }; },
      actions() {
        return [
          { id: 'relight', label: st.out ? 'Châm điếu mới' : 'Điếu mới' },
          { id: 'blow', label: 'Thổi sang', enabled: st.lung > 0.08 && stage.hasTarget(), needsTarget: true },
          { id: 'flick', label: 'Gạt tàn', enabled: st.ash > 0.03 },
        ];
      },
      action(id) {
        if (id === 'relight') relight();
        if (id === 'blow' && st.lung > 0.08) { startExhale(true); run.setState('effect'); }
        if (id === 'flick') flickAsh();
      },
      puff(dur = 1.7) {
        if (run.press()) setTimeout(() => run.release(), dur * 1000);
      },
    };
  },

  /** Người khác thổi khói sang: cụm khói tràn vào từ cạnh màn hình. */
  receive(stage, p, from) {
    const amt = clamp(Number(p.amount) || 0.5, 0.1, 1);
    const left = Math.random() < 0.5;
    stage.addFlow({
      t: 0.7 + amt * 1.8,
      tick(dt, s) {
        const u = s.h;
        const n = Math.random() < 0.6 ? Math.ceil(2 * (0.4 + amt)) : 0;
        for (let i = 0; i < n; i++) {
          s.fx.front.emit(left ? -u * 0.05 : s.w + u * 0.05, rand(s.h * 0.15, s.h * 0.95), {
            vx: (left ? 1 : -1) * rand(0.32, 0.6) * u * (0.6 + amt), vy: rand(-u * 0.05, u * 0.01),
            r: u * 0.03, grow: u * 0.07, life: 4.2, alpha: 0.3, spread: u * 0.04, drag: 0.976, lift: u * 0.005,
          });
        }
      },
    });
    if (!stage.muted) stage.sfx.whoosh(1.2 + amt, 0.28, 1600, 300);
    setTimeout(() => stage.fx.comics.add('burst', stage.w * rand(0.35, 0.65), stage.h * rand(0.45, 0.65), { text: 'KHỤ KHỤ!', size: stage.h * 0.06, life: 1.5, fill: P.cream, color: P.rust }), 900);
    stage.toast(`${from.name} vừa thổi khói vào mặt bạn — vẩy chuột để xua`, 'smoke');
  },

  icon(g, s) {
    const T = tube({ x: s * 0.82, y: s * 0.86 }, s * 0.17, { x: s * 0.2, y: s * 0.2 }, s * 0.085, 0.36);
    const Ti = tube({ x: s * 0.82, y: s * 0.86 }, s * 0.17 * 1.18, { x: s * 0.2, y: s * 0.2 }, s * 0.085 * 1.2, 0.36);
    const lwv = Math.max(1.5, s * 0.035);
    g.beginPath(); Ti.band(g, 0, 1, -1, 1, 8); g.fillStyle = P.ink; g.fill();
    g.beginPath(); Ti.cap(g, 1); g.fill();
    const f = (t0, t1, k0, k1, c) => { g.beginPath(); T.band(g, t0, t1, k0, k1, 8); g.fillStyle = c; g.fill(); };
    f(0, 0.36, -1, 1, P.gold); f(0, 0.36, 0.45, 1, P.leather); f(0, 0.36, -0.9, -0.5, S.goldLight);
    f(0.36, 0.86, -1, 1, P.cream); f(0.36, 0.86, 0.42, 1, S.creamShade);
    f(0.86, 1, -1, 1, S.ash); f(0.86, 1, 0.4, 1, S.ashDark);
    g.beginPath(); T.cap(g, 1, 0.8); g.fillStyle = S.ember; g.fill();
    g.beginPath(); T.arc(g, 0.36); ink(g, lwv);
    g.beginPath(); T.arc(g, 0.86); ink(g, lwv * 0.8);
    g.beginPath(); T.cap(g, 1); ink(g, lwv * 0.8);
    // sợi khói nhỏ
    g.beginPath(); g.moveTo(s * 0.2, s * 0.12); g.bezierCurveTo(s * 0.1, s * 0.02, s * 0.3, -s * 0.02, s * 0.22, -s * 0.1);
    ink(g, Math.max(1.4, s * 0.03), hexA(P.cream, 0.9));
  },
};

function drawFlame(g, x, y, h, k, t) {
  g.save();
  g.translate(x, y);
  const wob = Math.sin(t * 40) * 0.08;
  g.scale(k * (1 + wob * 0.3), k * (1 - wob * 0.2));
  const path = (s) => {
    g.beginPath();
    g.moveTo(0, h * 0.18 * s);
    g.bezierCurveTo(-h * 0.32 * s, h * 0.05 * s, -h * 0.22 * s, -h * 0.45 * s, Math.sin(t * 23) * h * 0.06, -h * 0.85 * s);
    g.bezierCurveTo(h * 0.24 * s, -h * 0.42 * s, h * 0.3 * s, h * 0.05 * s, 0, h * 0.18 * s);
    g.closePath();
  };
  path(1); g.fillStyle = P.rust; g.fill(); ink(g, h * 0.06);
  path(0.68); g.fillStyle = P.gold; g.fill();
  path(0.36); g.fillStyle = S.emberHot; g.fill();
  g.restore();
}
