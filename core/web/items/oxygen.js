// Mặt nạ oxi — góc nhìn thứ nhất. Bình oxi ở góc dưới trái, mặt nạ cầm ở dưới;
// giữ để áp mặt nạ lên mặt (mặt nạ phóng to, viền cao su lấp cạnh dưới màn hình) và hít.
import { P, S, ink, grain, rand, clamp, lerp, hexA, comicText, FONT } from './art.js';
import { Spring } from './engine.js';

const PHASES = [
  { key: 'in', label: 'HÍT VÀO', dur: 4, hold: true },
  { key: 'hold', label: 'GIỮ', dur: 4, hold: true },
  { key: 'out', label: 'THỞ RA', dur: 4, hold: false },
  { key: 'rest', label: 'NGHỈ', dur: 4, hold: false },
];

// mặt nạ (toạ độ riêng của mặt nạ, đơn vị u)
function maskShell(g) {
  g.beginPath();
  g.moveTo(0, -0.165);
  g.bezierCurveTo(0.05, -0.16, 0.07, -0.08, 0.125, 0.02);
  g.bezierCurveTo(0.15, 0.08, 0.1, 0.13, 0, 0.13);
  g.bezierCurveTo(-0.1, 0.13, -0.15, 0.08, -0.125, 0.02);
  g.bezierCurveTo(-0.07, -0.08, -0.05, -0.16, 0, -0.165);
  g.closePath();
}

function drawMask(g, fog, t) {
  // dây đeo
  g.beginPath(); g.moveTo(-0.12, 0.03); g.bezierCurveTo(-0.22, 0.02, -0.3, 0.1, -0.36, 0.24);
  ink(g, 0.026); ink(g, 0.014, P.leather);
  g.beginPath(); g.moveTo(0.12, 0.03); g.bezierCurveTo(0.22, 0.02, 0.3, 0.1, 0.36, 0.24);
  ink(g, 0.026); ink(g, 0.014, P.leather);

  // vỏ trong suốt
  maskShell(g);
  g.fillStyle = hexA(P.teal, 0.62); g.fill();
  // lòng mặt nạ tối dần vào trong
  g.save(); maskShell(g); g.clip();
  const gr = g.createRadialGradient(0, 0.0, 0.01, 0, 0.0, 0.17);
  gr.addColorStop(0, hexA(S.tealDark, 0.85));
  gr.addColorStop(0.7, hexA(P.teal, 0.25));
  gr.addColorStop(1, hexA(S.tealLight, 0.1));
  g.fillStyle = gr; g.fillRect(-0.2, -0.2, 0.4, 0.4);
  // mảng bóng cel bên phải
  g.beginPath(); g.ellipse(0.11, 0.04, 0.08, 0.16, -0.25, 0, Math.PI * 2); g.fillStyle = hexA(S.tealDark, 0.45); g.fill();
  // hơi nước đọng
  if (fog > 0.02) {
    const fg = g.createRadialGradient(0, 0.02, 0, 0, 0.02, 0.16);
    fg.addColorStop(0, hexA(P.cream, 0.75 * fog));
    fg.addColorStop(1, hexA(P.cream, 0.2 * fog));
    g.fillStyle = fg; g.fillRect(-0.2, -0.2, 0.4, 0.4);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39, r = 0.04 + (i % 4) * 0.025;
      g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r * 1.1 + 0.02, 0.006, 0, 6.283);
      g.fillStyle = hexA(P.cream, 0.8 * fog); g.fill();
    }
  }
  g.restore();
  grain(g, maskShell, 0.35);

  // vệt sáng
  g.beginPath(); g.moveTo(-0.045, -0.12); g.bezierCurveTo(-0.075, -0.06, -0.095, 0.0, -0.1, 0.05);
  ink(g, 0.012, hexA(P.cream, 0.85));

  // van giữa
  g.beginPath(); g.arc(0, 0.035, 0.034, 0, Math.PI * 2); g.fillStyle = P.gold; g.fill(); ink(g, 0.008);
  g.beginPath(); g.arc(0, 0.035, 0.019, 0, Math.PI * 2); g.fillStyle = S.goldDark; g.fill();
  for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-0.011, 0.027 + i * 0.008); g.lineTo(0.011, 0.027 + i * 0.008); ink(g, 0.003); }

  // viền cao su kem (dày, bao quanh)
  maskShell(g); ink(g, 0.04);
  maskShell(g); ink(g, 0.024, P.cream);
  g.save(); maskShell(g); g.clip();
  g.beginPath(); g.ellipse(0.13, 0.06, 0.06, 0.2, -0.3, 0, Math.PI * 2); g.restore();
  maskShell(g); ink(g, 0.006, hexA(S.creamShade, 0.9));
}

function drawTank(g, level, flow, t) {
  // thân bình (toạ độ bình: gốc ở đáy, ngoài màn hình)
  const body = (gg) => {
    gg.moveTo(-0.085, 0.3); gg.lineTo(-0.085, -0.3);
    gg.bezierCurveTo(-0.085, -0.4, 0.085, -0.4, 0.085, -0.3);
    gg.lineTo(0.085, 0.3); gg.closePath();
  };
  g.beginPath(); body(g); g.fillStyle = P.teal; g.fill();
  g.save(); g.beginPath(); body(g); g.clip();
  g.fillStyle = S.tealDark; g.fillRect(0.035, -0.5, 0.06, 0.9);
  g.fillStyle = S.tealLight; g.fillRect(-0.07, -0.5, 0.028, 0.9);
  // nhãn kem
  g.fillStyle = P.cream; g.fillRect(-0.1, -0.16, 0.2, 0.15);
  g.fillStyle = S.creamShade; g.fillRect(0.035, -0.16, 0.06, 0.15);
  g.beginPath(); g.moveTo(-0.1, -0.16); g.lineTo(0.1, -0.16); g.moveTo(-0.1, -0.01); g.lineTo(0.1, -0.01); ink(g, 0.006);
  g.restore();
  g.save(); g.translate(-0.005, -0.085); g.font = `900 0.07px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = P.rust; g.fillText('O₂', 0, 0); g.restore();
  grain(g, body, 0.45);
  g.beginPath(); body(g); ink(g, 0.009);

  // cổ van vàng
  g.beginPath(); g.rect(-0.03, -0.44, 0.06, 0.07); g.fillStyle = P.gold; g.fill();
  g.fillStyle = S.goldDark; g.fillRect(0.008, -0.44, 0.022, 0.07);
  g.beginPath(); g.rect(-0.03, -0.44, 0.06, 0.07); ink(g, 0.008);
  // tay vặn
  g.beginPath(); g.ellipse(0, -0.455, 0.05, 0.016, 0, 0, Math.PI * 2); g.fillStyle = P.rust; g.fill(); ink(g, 0.007);

  // đồng hồ áp suất
  g.save(); g.translate(0.06, -0.41);
  g.beginPath(); g.arc(0, 0, 0.042, 0, Math.PI * 2); g.fillStyle = P.cream; g.fill(); ink(g, 0.008);
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI * (0.8 + (i / 6) * 1.4);
    g.beginPath(); g.moveTo(Math.cos(a) * 0.03, Math.sin(a) * 0.03); g.lineTo(Math.cos(a) * 0.037, Math.sin(a) * 0.037);
    ink(g, 0.004, i < 2 ? P.rust : P.ink);
  }
  const a = Math.PI * (0.8 + clamp(level, 0, 1.2) / 1.2 * 1.4) + (flow ? Math.sin(t * 40) * 0.03 : 0);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 0.032, Math.sin(a) * 0.032); ink(g, 0.006, P.rust);
  g.beginPath(); g.arc(0, 0, 0.007, 0, Math.PI * 2); g.fillStyle = P.ink; g.fill();
  g.restore();

  // bình tạo ẩm (nước sủi bọt khi đang thở)
  g.save(); g.translate(-0.13, -0.2);
  const jar = (gg) => { gg.moveTo(-0.04, -0.07); gg.lineTo(0.04, -0.07); gg.lineTo(0.045, 0.08); gg.quadraticCurveTo(0, 0.1, -0.045, 0.08); gg.closePath(); };
  g.beginPath(); jar(g); g.fillStyle = hexA(P.cream, 0.35); g.fill();
  g.save(); g.beginPath(); jar(g); g.clip();
  g.fillStyle = hexA(S.tealLight, 0.8); g.fillRect(-0.06, -0.02 + Math.sin(t * 9) * (flow ? 0.004 : 0.001), 0.12, 0.14);
  if (flow) for (let i = 0; i < 6; i++) {
    const y = 0.07 - ((t * 0.18 + i * 0.023) % 0.09);
    g.beginPath(); g.arc(Math.sin(i * 3 + t * 6) * 0.018, y, 0.005, 0, 6.283); g.strokeStyle = P.cream; g.lineWidth = 0.003; g.stroke();
  }
  g.restore();
  g.beginPath(); jar(g); ink(g, 0.007);
  g.beginPath(); g.rect(-0.03, -0.09, 0.06, 0.025); g.fillStyle = P.gold; g.fill(); ink(g, 0.006);
  g.restore();
}

export const oxygen = {
  id: 'oxygen',
  name: 'Mặt nạ oxi',
  verb: 'Hít',
  hint: 'Giữ chuột lên mặt nạ để áp lên mặt và hít oxi, thả ra để thở ra.',
  anchor: { x: 0.44, y: 1 },
  poses: {
    enter: { x: -0.05, y: 0.7, rot: -0.15, s: 1 },
    idle: { x: 0, y: 0, rot: 0, s: 1 },
    active: { x: 0, y: 0, rot: 0, s: 1 },
    exit: { x: -0.05, y: 0.9, rot: -0.18, s: 1 },
  },

  create(run) {
    const stage = run.stage;
    const sfx = run.sfx;
    const hiss = sfx.loop({ type: 'highpass', freq: 3200, q: 0.5, gain: 0.07 });
    const wear = new Spring(0, 90, 15); // 0 = cầm ở dưới, 1 = áp lên mặt
    const st = { lung: 0, fog: 0, exhale: 0, guide: false, phase: 0, phaseT: 0, score: [], refill: 0, mistT: 0 };

    // vị trí mặt nạ trong toạ độ vật phẩm
    const maskPose = () => {
      const k = wear.v;
      return { x: lerp(0.11, 0.07, k), y: lerp(-0.12, 0.17, k), s: lerp(1, 2.55, k), r: lerp(-0.2, 0, k) };
    };
    const TANK = { x: -0.36, y: 0.12, r: -0.1 };
    const valveTop = () => {
      const c = Math.cos(TANK.r), s = Math.sin(TANK.r);
      return { x: TANK.x + (0 * c - -0.455 * s), y: TANK.y + (0 * s + -0.455 * c) };
    };

    return {
      canPress() {
        if (stage.oxygenTank <= 0.01) { stage.toast('Bình hết oxi — bấm “Đổi bình”'); return false; }
        return true;
      },
      onPress() { hiss.start(); },
      onRelease(dur, silent) {
        hiss.stop();
        if (silent) return 'idle';
        if (st.lung > 0.1) { st.exhale = 1 + st.lung; st.fog = Math.min(1, 0.4 + st.lung); sfx.whoosh(1 + st.lung, 0.12, 900, 250); }
        return 'effect';
      },
      effectDone() { return st.exhale <= 0; },
      onState(s) { if (s === 'exit') hiss.stop(); },
      onGone() { hiss.stop(); },

      update(dt) {
        const u = run.u;
        const flowing = run.holding && stage.oxygenTank > 0.01;
        wear.target = run.holding ? 1 : 0;
        wear.step(dt);
        if (flowing) {
          stage.oxygenTank = Math.max(0, stage.oxygenTank - dt * 0.011);
          st.lung = Math.min(1, st.lung + dt / 4);
          st.fog = Math.max(0, st.fog - dt * 0.6);
          // sương oxi từ van tràn về phía mắt
          st.mistT -= dt;
          if (st.mistT <= 0) {
            const m = maskPose();
            const p = run.toScreen(m.x, m.y + 0.035 * m.s);
            stage.fx.mist.emit(p.x + rand(-u * 0.05, u * 0.05), p.y - u * 0.05, { vx: rand(-u * 0.05, u * 0.05), vy: -u * rand(0.04, 0.09), r: u * 0.03, grow: u * 0.06, life: 1.6, alpha: 0.35, spread: u * 0.02, lift: 0 });
            st.mistT = 0.05;
          }
          if (Math.random() < 0.12) sfx.blip(rand(500, 900), 0.04, 0.025);
          if (stage.oxygenTank <= 0.01) { stage.toast('Bình hết oxi rồi'); hiss.stop(); }
        } else {
          st.lung = Math.max(0, st.lung - dt / 3.5);
          st.fog = Math.max(0, st.fog - dt * 0.35);
        }
        if (st.exhale > 0) {
          st.exhale -= dt;
          const m = maskPose();
          const p = run.toScreen(m.x, m.y);
          if (Math.random() < 0.6) stage.fx.back.emit(p.x + rand(-u * 0.06, u * 0.06), p.y - u * 0.04, { vx: rand(-u * 0.04, u * 0.04), vy: -u * 0.14, r: u * 0.025, grow: u * 0.07, life: 2.2, alpha: 0.26, spread: u * 0.04 });
        }
        if (st.refill > 0) st.refill -= dt;

        // thở theo nhịp 4-4-4-4
        if (st.guide) {
          st.phaseT += dt;
          const ph = PHASES[st.phase];
          st.score.push(run.holding === ph.hold ? 1 : 0);
          if (st.score.length > 600) st.score.shift();
          if (st.phaseT >= ph.dur) { st.phaseT = 0; st.phase = (st.phase + 1) % 4; sfx.blip(st.phase % 2 ? 520 : 780, 0.12, 0.06); }
        }
      },

      draw(g) {
        const t = run.t;
        const flowing = run.holding && stage.oxygenTank > 0.01;
        // bình oxi
        g.save(); g.translate(TANK.x, TANK.y); g.rotate(TANK.r);
        drawTank(g, stage.oxygenTank, flowing, t);
        g.restore();

        // ống dẫn: từ van bình tới van mặt nạ
        const m = maskPose();
        const v = valveTop();
        const end = { x: m.x + Math.sin(-m.r) * 0.0 , y: m.y + 0.07 * m.s };
        g.beginPath();
        g.moveTo(v.x + 0.02, v.y);
        g.bezierCurveTo(v.x + 0.14, v.y - 0.12, end.x - 0.05, end.y + 0.25, end.x, end.y);
        ink(g, 0.04);
        ink(g, 0.026, S.tealLight);
        g.setLineDash([0.006, 0.014]); ink(g, 0.026, hexA(S.tealDark, 0.6)); g.setLineDash([]);

        // mặt nạ
        g.save(); g.translate(m.x, m.y); g.rotate(m.r); g.scale(m.s, m.s);
        drawMask(g, st.fog, t);
        g.restore();

        // hướng dẫn nhịp thở
        if (st.guide) {
          const ph = PHASES[st.phase];
          const left = Math.ceil(ph.dur - st.phaseT);
          comicText(g, `${ph.label} ${left}`, 0.07, -0.42, 0.05, { fill: ph.hold ? P.cream : P.gold, rot: -0.04 });
          g.beginPath(); g.arc(0.07, -0.36, 0.022, -Math.PI / 2, -Math.PI / 2 + (st.phaseT / ph.dur) * Math.PI * 2);
          ink(g, 0.008, P.gold);
        }
      },

      hit(x, y) {
        const m = maskPose();
        if (Math.hypot((x - m.x) / m.s, (y - m.y) / m.s) < 0.17) return true;
        const dx = x - TANK.x, dy = y - TANK.y;
        return Math.abs(dx) < 0.1 && dy > -0.48 && dy < 0.3;
      },
      bounds() { return { x0: -0.55, y0: -0.62, x1: 0.5, y1: 0.6 }; },

      status() {
        if (run.holding) return { action: 'breathe-in', level: st.lung };
        if (st.exhale > 0) return { action: 'breathe-out', level: st.lung };
        return { action: 'idle', level: st.lung };
      },
      meter() { return { label: 'Bình O₂', value: clamp(stage.oxygenTank, 0, 1) }; },
      actions() {
        const acc = st.score.length ? Math.round((st.score.reduce((a, b) => a + b, 0) / st.score.length) * 100) : 0;
        return [
          { id: 'refill', label: 'Đổi bình' },
          { id: 'share', label: 'Chia 20%', enabled: stage.oxygenTank > 0.2 && stage.hasTarget(), needsTarget: true },
          { id: 'guide', label: st.guide ? `Theo nhịp · ${acc}%` : 'Thở theo nhịp', on: st.guide },
        ];
      },
      action(id) {
        if (id === 'refill') { stage.oxygenTank = 1; st.refill = 1; sfx.whoosh(0.5, 0.15, 4000, 1500); stage.toast('Đã thay bình oxi mới'); }
        if (id === 'share' && stage.oxygenTank > 0.2) { stage.oxygenTank -= 0.2; stage.sendToTarget({ kind: 'oxygen', amount: 0.2 }); sfx.blip(500, 0.1); }
        if (id === 'guide') { st.guide = !st.guide; st.phase = 0; st.phaseT = 0; st.score = []; }
      },
      puff(dur = 2.5) { if (run.press()) setTimeout(() => run.release(), dur * 1000); },
    };
  },

  receive(stage, p, from) {
    const amt = clamp(Number(p.amount) || 0.2, 0.05, 1);
    stage.oxygenTank = Math.min(1.5, stage.oxygenTank + amt);
    const { w, h } = stage;
    stage.addFlow({
      t: 1.4,
      tick() { stage.fx.bubbles.emit(rand(w * 0.1, w * 0.9), h + 10, 30, 2, { min: h * 0.006, max: h * 0.016, vmin: h * 0.12, vmax: h * 0.3, lmin: 2, lmax: 4 }); },
    });
    stage.fx.comics.add('burst', w * 0.5, h * 0.55, { text: `+${Math.round(amt * 100)}% O₂`, size: h * 0.07, fill: P.teal, color: P.cream, life: 1.8 });
    if (!stage.muted) stage.sfx.ding();
    stage.toast(`${from.name} chia cho bạn ${Math.round(amt * 100)}% bình oxi`);
  },

  icon(g, s) {
    g.save(); g.translate(s * 0.5, s * 0.56); g.scale(s, s);
    g.save(); g.translate(-0.12, 0.42); g.scale(0.85, 0.85); drawTank(g, 0.8, false, 0); g.restore();
    g.save(); g.translate(0.17, -0.02); g.rotate(-0.25); g.scale(1.45, 1.45); drawMask(g, 0, 0); g.restore();
    g.restore();
  },
};
