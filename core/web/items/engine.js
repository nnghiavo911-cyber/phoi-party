// Item Engine — máy trạng thái + chuyển động dùng chung cho mọi vật phẩm.
//
//   enter  : trượt lên từ cạnh dưới màn hình (lò xo, hơi nảy)
//   idle   : nhấp nhô nhẹ
//   active : người dùng đang giữ (rít / hít / thổi) — chuyển động riêng của vật phẩm
//   effect : hiệu ứng sau khi thả (nhả khói, thở ra…) — vật phẩm về tư thế nghỉ
//   exit   : trượt xuống và biến mất
//   receive: (ở overlay) hiệu ứng khi người khác gửi tới — mỗi vật phẩm tự định nghĩa
//
// Chuyển động vật thể (pose: x, y, rot, scale bằng lò xo) tách khỏi hạt (stage.fx.*),
// nên có thể chỉnh kích thước/vị trí vật phẩm và độ đậm hiệu ứng độc lập.
//
// Định nghĩa một vật phẩm (xem cigarette.js):
//   {
//     id, name, hint,
//     anchor: { x, y }            // điểm neo, theo tỉ lệ màn hình (1 = cạnh dưới)
//     poses: { enter, idle, active, exit }   // { x, y, rot, s } theo đơn vị u (= chiều cao màn hình × scale)
//     create(runner, opts) -> instance { update, draw, hit, bounds, onPress, onRelease, status, actions, ... }
//     receive(stage, payload, from) // hiệu ứng khi nhận
//     icon(g, size)                 // icon cho bảng chọn / kho đồ
//   }

export class Spring {
  constructor(v = 0, k = 150, c = 19) { this.v = v; this.target = v; this.vel = 0; this.k = k; this.c = c; }
  step(dt) {
    // chia nhỏ bước cho ổn định khi tụt khung hình
    const n = Math.ceil(dt / 0.008);
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = this.k * (this.target - this.v) - this.c * this.vel;
      this.vel += a * h; this.v += this.vel * h;
    }
  }
  snap(v) { this.v = this.target = v; this.vel = 0; }
}

const DEFAULT_POSES = {
  enter: { x: 0, y: 0.75, rot: 0.22, s: 1 },
  idle: { x: 0, y: 0, rot: 0, s: 1 },
  active: { x: 0, y: 0, rot: 0, s: 1.04 },
  exit: { x: 0.02, y: 0.85, rot: 0.25, s: 1 },
};

export class ItemRunner {
  constructor(def, stage, opts = {}) {
    this.def = def;
    this.stage = stage;
    this.poses = { ...DEFAULT_POSES, ...(def.poses || {}) };
    const e = this.poses.enter;
    this.pose = { x: new Spring(e.x, 120, 15), y: new Spring(e.y, 120, 15), rot: new Spring(e.rot, 110, 14), s: new Spring(e.s, 160, 18) };
    this.state = 'enter';
    this.st = 0; // thời gian ở trạng thái hiện tại
    this.t = 0;
    this.holding = false;
    this.holdT = 0;
    this.inst = def.create(this, opts);
    this.setState('enter');
  }

  get u() { return this.stage.h * (this.stage.settings.scale || 1); }
  get w() { return this.stage.w; }
  get h() { return this.stage.h; }
  get fx() { return this.stage.fx; }
  get sfx() { return this.stage.sfx; }
  get alive() { return this.state !== 'gone'; }

  anchor() {
    const a = this.def.anchor, s = this.stage.settings;
    return { x: (a.x + (s.offsetX || 0)) * this.stage.w, y: (a.y + (s.offsetY || 0)) * this.stage.h };
  }

  setState(s) {
    const prev = this.state;
    this.state = s;
    this.st = 0;
    const p = s === 'effect' ? this.poses.idle : this.poses[s];
    if (p) {
      this.pose.x.target = p.x; this.pose.y.target = p.y; this.pose.rot.target = p.rot; this.pose.s.target = p.s;
    }
    this.inst.onState?.(s, prev);
    this.stage.onRunnerState?.(this, s, prev);
  }

  press() {
    if (!['idle', 'effect', 'active'].includes(this.state) || this.holding) return false;
    if (this.inst.canPress && !this.inst.canPress()) return false;
    this.holding = true; this.holdT = 0;
    this.setState('active');
    this.inst.onPress?.();
    return true;
  }

  release() {
    if (!this.holding) return;
    this.holding = false;
    const dur = this.holdT;
    const next = this.inst.onRelease?.(dur);
    if (this.state === 'active') this.setState(next || 'effect');
  }

  exit() {
    if (this.state === 'exit' || this.state === 'gone') return;
    if (this.holding) { this.holding = false; this.inst.onRelease?.(0, true); }
    this.setState('exit');
  }

  update(dt) {
    this.t += dt; this.st += dt;
    if (this.holding) this.holdT += dt;
    if (this.state === 'enter' && this.st > 0.05) this.setState('idle');
    if (this.state === 'effect' && this.inst.effectDone?.()) this.setState('idle');
    for (const sp of Object.values(this.pose)) sp.step(dt);
    this.inst.update(dt);
    if (this.state === 'exit' && this.pose.y.v > this.poses.exit.y * 0.92) {
      this.state = 'gone';
      this.inst.onGone?.();
      this.stage.onRunnerState?.(this, 'gone', 'exit');
    }
  }

  // ---- biến đổi toạ độ (nhấp nhô idle cộng thêm, không qua lò xo)
  matrix() {
    const a = this.anchor(), u = this.u;
    const calm = this.state === 'active' ? 0.35 : 1;
    const bobY = Math.sin(this.t * 1.15) * 0.0045 * calm + Math.sin(this.t * 2.3) * 0.0012;
    const bobR = Math.sin(this.t * 0.75) * 0.006 * calm;
    const extra = this.inst.poseOffset?.() || { x: 0, y: 0, rot: 0, s: 0 };
    const x = a.x + (this.pose.x.v + extra.x) * u;
    const y = a.y + (this.pose.y.v + bobY + extra.y) * u;
    const r = this.pose.rot.v + bobR + extra.rot;
    const s = this.pose.s.v + (extra.s || 0);
    return { x, y, r, s, u };
  }
  apply(g) {
    const m = this.matrix();
    g.translate(m.x, m.y); g.rotate(m.r); g.scale(m.s, m.s);
    return m;
  }
  /** điểm cục bộ (đơn vị u) -> px màn hình */
  toScreen(lx, ly) {
    const m = this.matrix();
    const x = lx * m.u * m.s, y = ly * m.u * m.s;
    const c = Math.cos(m.r), s = Math.sin(m.r);
    return { x: m.x + x * c - y * s, y: m.y + x * s + y * c };
  }
  /** px màn hình -> điểm cục bộ (đơn vị u) */
  toLocal(sx, sy) {
    const m = this.matrix();
    const dx = sx - m.x, dy = sy - m.y;
    const c = Math.cos(-m.r), s = Math.sin(-m.r);
    return { x: (dx * c - dy * s) / (m.u * m.s), y: (dx * s + dy * c) / (m.u * m.s) };
  }

  draw(g) {
    g.save();
    const m = this.apply(g);
    g.scale(m.u, m.u); // vật phẩm vẽ theo đơn vị u
    this.inst.draw(g, m);
    g.restore();
  }

  hit(sx, sy) {
    if (!['idle', 'active', 'effect'].includes(this.state)) return false;
    const p = this.toLocal(sx, sy);
    return !!this.inst.hit?.(p.x, p.y);
  }

  /** hộp bao trên màn hình (để chỉ xoá vùng bẩn) */
  screenBounds() {
    const b = this.inst.bounds?.() || { x0: -0.5, y0: -0.8, x1: 0.5, y1: 0.3 };
    const pts = [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].map(([x, y]) => this.toScreen(x, y));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  }

  status() { return this.inst.status?.() || { action: this.holding ? 'active' : 'idle', level: 0 }; }
  actions() { return this.inst.actions?.() || []; }
}
