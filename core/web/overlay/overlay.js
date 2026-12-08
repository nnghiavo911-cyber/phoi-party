// Overlay trên desktop: vẽ vật phẩm (góc nhìn thứ nhất) + hiệu ứng thẳng lên màn hình.
// Cửa sổ trong suốt, bấm xuyên qua trừ chỗ có vật phẩm / bảng chọn (báo về tiến trình chính).
import { Net } from '../js/net.js';
import * as audio from '../js/audio.js';
import { ITEMS, ORDER, receive as receiveFx } from '../items/index.js';
import { ItemRunner } from '../items/engine.js';
import { Wisps, Puffs, Sparks, Debris, Bubbles, Comics } from '../items/particles.js';
import { hat } from '../items/art.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const DISPLAY = params.get('display') || '0';
const PRIMARY = params.get('primary') === '1';
const DEMO = params.get('demo'); // xem thử trong trình duyệt: overlay.html?demo=smoke

// ------------------------------------------------------------------ canvas
const layers = {
  back: { el: $('#back'), dpr: 1 },
  main: { el: $('#main'), dpr: Math.min(2, window.devicePixelRatio || 1) },
  front: { el: $('#front'), dpr: 1 },
};
for (const l of Object.values(layers)) l.g = l.el.getContext('2d');

// ------------------------------------------------------------------ stage (dùng chung cho mọi vật phẩm)
const stage = {
  w: innerWidth, h: innerHeight,
  settings: { scale: 1, offsetX: 0, offsetY: 0, smoke: 1, sound: true, picker: true, shortcuts: {} },
  fx: {
    wisps: new Wisps(),
    back: new Puffs('242,228,201', 500),
    front: new Puffs('242,228,201', 900),
    mist: new Puffs('147,179,170', 400),
    sparks: new Sparks(),
    debris: new Debris(),
    bubbles: new Bubbles(),
    comics: new Comics(),
  },
  runner: null,
  pending: null,
  flows: [],
  visitors: [], // vật thể tạm (bóng người khác chuyền tới, bóng thả bay…) — { update(dt)->alive, draw(g), hit?(x,y), click?() }
  players: [],
  target: null,
  you: null,
  muted: false,
  oxygenTank: Number(localStorage.getItem('phoi.o2') || 1),
  sfx: {
    ...audio,
    loop: (o) => new audio.Loop(o),
    squeak: () => new audio.Squeak(),
  },
  toast,
  hasTarget() {
    if (!this.target) return false;
    if (this.target === '*') return this.players.some((p) => p.id !== this.you);
    return this.players.some((p) => p.id === this.target);
  },
  sendToTarget(payload) { if (this.hasTarget()) net.send('send', { to: this.target, payload }); },
  addFlow(f) { this.flows.push(f); wake(); },
  addVisitor(v) { this.visitors.push(v); wake(); },
  useItem,
  onRunnerState(r, s) {
    if (r !== stage.runner) return;
    if (s === 'gone') {
      stage.runner = null;
      if (stage.pending) { const p = stage.pending; stage.pending = null; useItem(p.id, p.opts); }
      else { net.send('ov:item', { item: null }); renderPicker(); }
    }
    sendStatus(true);
    renderPicker();
  },
};

audio.unlock();

// ------------------------------------------------------------------ vật phẩm
function useItem(id, opts = {}) {
  const def = ITEMS[id];
  if (!def) return;
  const r = stage.runner;
  if (r && r.alive && r.state !== 'exit') {
    if (r.def.id === id && !opts.size) return;
    stage.pending = { id, opts };
    r.exit();
    return;
  }
  if (r && r.state === 'exit') { stage.pending = { id, opts }; return; }
  stage.runner = new ItemRunner(def, stage, opts);
  net.send('ov:item', { item: id });
  renderPicker();
  wake();
}

// ------------------------------------------------------------------ mạng
const net = new Net(() => ({ role: 'overlay', display: DISPLAY }));
net.on('welcome', (m) => applyDesk(m));
net.on('desk', (m) => applyDesk(m));
net.on('roster', (m) => { stage.players = m.players || []; renderPicker(); });
net.on('ov:use', (m) => useItem(m.item, m.opts || {}));
net.on('ov:exit', () => { if (stage.runner) stage.runner.exit(); stage.pending = null; });
net.on('ov:puff', () => stage.runner?.inst.puff?.());
net.on('ov:receive', (m) => {
  if (!m.from || !m.payload) return;
  stage.muted = !!m.muted;
  receiveFx(stage, m.payload, m.from);
  stage.muted = false;
  wake();
});
net.on('toast', (m) => toast(m.text));

function applyDesk(m) {
  if (m.settings) {
    stage.settings = { ...stage.settings, ...m.settings };
    audio.setEnabled(!!stage.settings.sound);
  }
  if ('target' in m) stage.target = m.target;
  if (m.you) stage.you = m.you;
  if (m.players) stage.players = m.players;
  renderPicker();
  wake();
}

let lastStatus = { k: '', t: 0, lv: 0 };
function sendStatus(force) {
  const r = stage.runner;
  const st = r && r.alive ? r.status() : { action: 'idle', level: 0 };
  const station = r && r.alive ? r.def.id : null;
  const k = `${station}:${st.action}`;
  const t = performance.now();
  if (force || k !== lastStatus.k || (t - lastStatus.t > 400 && Math.abs(st.level - lastStatus.lv) > 0.08)) {
    net.send('status', { status: station ? { station, action: st.action, level: st.level } : null });
    lastStatus = { k, t, lv: st.level };
  }
}

// ------------------------------------------------------------------ chuột: bấm xuyên / tương tác
const mouse = { x: -1, y: -1, inside: false, last: null };
let interactive = false;
let holdingItem = false;

function setInteractive(v) {
  if (v === interactive) return;
  interactive = v;
  net.send('ov:interactive', { on: v });
}

function overUi(x, y) {
  for (const el of [$('#picker'), $('#pkBadge')]) {
    if (el.hidden) continue;
    const r = el.getBoundingClientRect();
    if (x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4) return true;
  }
  return false;
}

function hitAnything(x, y) {
  if (overUi(x, y)) return 'ui';
  for (let i = stage.visitors.length - 1; i >= 0; i--) if (stage.visitors[i].hit?.(x, y)) return stage.visitors[i];
  if (stage.runner && stage.runner.hit(x, y)) return 'item';
  return null;
}

window.addEventListener('mousemove', (e) => {
  const x = e.clientX, y = e.clientY;
  mouse.inside = true;
  if (mouse.last) {
    const sp = Math.hypot(x - mouse.last.x, y - mouse.last.y);
    if (sp > 3) {
      // vẩy chuột xua khói
      const f = Math.min(40, sp) * 12;
      stage.fx.front.push(x, y, 150, f);
      stage.fx.back.push(x, y, 110, f * 0.6);
      stage.fx.wisps.push(x, y, 80, f * 0.5);
      if (stage.fx.front.count + stage.fx.back.count > 0) wake();
    }
  }
  mouse.last = { x, y }; mouse.x = x; mouse.y = y;
  setInteractive(holdingItem || dragging || !!hitAnything(x, y));
  document.body.style.cursor = !overUi(x, y) && hitAnything(x, y) ? 'grab' : 'default';
});
document.addEventListener('mouseleave', () => { mouse.inside = false; mouse.last = null; if (!holdingItem && !dragging) setInteractive(false); });

window.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || overUi(e.clientX, e.clientY)) return;
  const h = hitAnything(e.clientX, e.clientY);
  if (h === 'item') {
    if (stage.runner.press()) {
      holdingItem = true;
      document.body.style.cursor = 'grabbing';
      try { document.body.setPointerCapture(e.pointerId); } catch {}
      sendStatus(true); renderPicker(); wake();
    }
  } else if (h && h.click) {
    h.click(e.clientX, e.clientY);
    wake();
  }
});
const endHold = () => {
  if (!holdingItem) return;
  holdingItem = false;
  stage.runner?.release();
  document.body.style.cursor = 'default';
  sendStatus(true); renderPicker();
  if (!hitAnything(mouse.x, mouse.y)) setInteractive(false);
};
window.addEventListener('pointerup', endHold);
window.addEventListener('pointercancel', endHold);
window.addEventListener('blur', endHold);
window.addEventListener('dblclick', (e) => {
  if (stage.runner && stage.runner.hit(e.clientX, e.clientY)) stage.runner.inst.dblclick?.();
});

// ------------------------------------------------------------------ bảng chọn nổi
const picker = $('#picker');
const badge = $('#pkBadge');
let dragging = false;
let collapsed = false;

hat($('#pkHat').getContext('2d'), 32, 20, 60);
hat(badge.querySelector('canvas').getContext('2d'), 32, 20, 60);

const KEY_LABEL = (acc) => String(acc || '').replace('CommandOrControl+', '').replace('Alt+', '').replace('Space', '␣');
function buildItems() {
  const box = $('#pkItems');
  box.innerHTML = '';
  for (const id of ORDER) {
    const def = ITEMS[id];
    const b = document.createElement('button');
    b.className = 'pk-item'; b.dataset.item = id; b.title = def.name;
    const c = document.createElement('canvas'); c.width = c.height = 84;
    const g = c.getContext('2d'); def.icon(g, 84);
    const k = document.createElement('span'); k.className = 'kbd';
    b.append(c, k);
    b.onclick = () => {
      if (stage.runner && stage.runner.def.id === id && stage.runner.state !== 'exit') stage.runner.exit();
      else useItem(id);
    };
    box.appendChild(b);
  }
  const more = document.createElement('button');
  more.className = 'pk-item'; more.title = 'Mở Phổi Party';
  more.innerHTML = '<span class="pk-more">•••</span>';
  more.onclick = () => net.send('desk:open', {});
  box.appendChild(more);
}
buildItems();

function targetLabel() {
  const t = stage.target;
  if (!t) return 'Người nhận: chưa chọn';
  if (t === '*') return 'Gửi: Mọi người';
  const p = stage.players.find((x) => x.id === t);
  return p ? `Gửi: ${p.name}` : 'Người nhận: chưa chọn';
}

$('#pkTarget').onclick = () => {
  const others = stage.players.filter((p) => p.id !== stage.you);
  const cycle = [null, ...(others.length ? ['*'] : []), ...others.map((p) => p.id)];
  const i = cycle.indexOf(stage.target);
  const next = cycle[(i + 1) % cycle.length];
  stage.target = next;
  net.send('desk:target', { id: next });
  if (!others.length) toast('Chưa thấy ai trong mạng');
  renderPicker();
};
$('#pkMin').onclick = () => { collapsed = true; renderPicker(); };
badge.onclick = () => { collapsed = false; renderPicker(); };

function pickerVisible() {
  if (!stage.settings.picker) return false;
  return !!(stage.runner && stage.runner.alive) || PRIMARY || DEMO;
}

let lastActs = '';
function renderPicker() {
  const show = pickerVisible();
  picker.hidden = !show || collapsed;
  badge.hidden = !show || !collapsed;
  if (!show) return;
  const r = stage.runner && stage.runner.alive && stage.runner.state !== 'exit' ? stage.runner : null;
  const sc = stage.settings.shortcuts || {};
  document.querySelectorAll('.pk-item[data-item]').forEach((b) => {
    b.classList.toggle('is-on', !!r && r.def.id === b.dataset.item);
    b.querySelector('.kbd').textContent = KEY_LABEL(sc[b.dataset.item]);
  });
  $('#pkRun').hidden = !r;
  if (!r) return;
  $('#pkTarget').textContent = targetLabel();
  const acts = r.actions();
  const sig = JSON.stringify(acts.map((a) => [a.id, a.label, a.enabled !== false, !!a.on]));
  if (sig !== lastActs) {
    lastActs = sig;
    const box = $('#pkActs');
    box.innerHTML = '';
    for (const a of acts) {
      const b = document.createElement('button');
      b.className = 'pk-act' + (a.on ? ' on' : '');
      b.textContent = a.label;
      if (a.enabled === false) b.setAttribute('disabled', '');
      b.onclick = () => { r.inst.action?.(a.id); renderPicker(); wake(); };
      box.appendChild(b);
    }
  }
}

function meterTick() {
  const r = stage.runner;
  if (!r || picker.hidden || $('#pkRun').hidden) return;
  const m = r.inst.meter?.() || { label: 'Phổi', lung: 0 };
  $('#pkMeterLabel').textContent = m.label;
  $('#pkLung').style.width = `${Math.round((m.value ?? m.lung) * 100)}%`;
}

// kéo bảng chọn
let dragOff = null;
$('#pkHead').addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  dragging = true;
  const r = picker.getBoundingClientRect();
  dragOff = { x: e.clientX - r.left, y: e.clientY - r.top };
  $('#pkHead').setPointerCapture(e.pointerId);
});
$('#pkHead').addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const x = Math.max(0, Math.min(innerWidth - picker.offsetWidth, e.clientX - dragOff.x));
  const y = Math.max(0, Math.min(innerHeight - picker.offsetHeight, e.clientY - dragOff.y));
  picker.style.left = `${x}px`; picker.style.top = `${y}px`; picker.style.right = 'auto';
  badge.style.left = `${x + picker.offsetWidth - 56}px`; badge.style.top = `${y}px`; badge.style.right = 'auto';
});
$('#pkHead').addEventListener('pointerup', () => {
  if (!dragging) return;
  dragging = false;
  const r = picker.getBoundingClientRect();
  net.send('ov:pickerPos', { x: r.left / innerWidth, y: r.top / innerHeight });
});
function placePicker() {
  const p = stage.settings.pickerPos;
  if (!p || p.display !== DISPLAY) return;
  const x = Math.max(0, Math.min(innerWidth - 260, p.x * innerWidth));
  const y = Math.max(0, Math.min(innerHeight - 160, p.y * innerHeight));
  picker.style.left = `${x}px`; picker.style.top = `${y}px`; picker.style.right = 'auto';
  badge.style.left = `${x + 192}px`; badge.style.top = `${y}px`; badge.style.right = 'auto';
}

// ------------------------------------------------------------------ thông báo
function toast(text, kind = '') {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`; el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  toastUntil = performance.now() + 4200;
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 3800);
  wake();
}
let toastUntil = 0;

// ------------------------------------------------------------------ vòng lặp vẽ (chỉ chạy khi có gì để vẽ)
function resize() {
  stage.w = innerWidth; stage.h = innerHeight;
  for (const l of Object.values(layers)) {
    l.el.width = Math.round(stage.w * l.dpr); l.el.height = Math.round(stage.h * l.dpr);
  }
  placePicker();
}
addEventListener('resize', resize);
resize();

let running = false;
let last = 0;
let idleSent = false;
let uiTick = 0;

function wake() {
  idleSent = false;
  if (running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(frame);
}

function busy() {
  const f = stage.fx;
  return !!stage.runner || stage.flows.length || stage.visitors.length ||
    f.wisps.count || f.back.count || f.front.count || f.mist.count || f.sparks.count || f.debris.count || f.bubbles.count || f.comics.count;
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const { w, h } = stage;
  const k = stage.settings.smoke ?? 1;

  // ---- cập nhật
  if (stage.runner) stage.runner.update(dt);
  for (let i = stage.flows.length - 1; i >= 0; i--) {
    const f = stage.flows[i]; f.t -= dt; f.tick(dt, stage);
    if (f.t <= 0) stage.flows.splice(i, 1);
  }
  for (let i = stage.visitors.length - 1; i >= 0; i--) if (!stage.visitors[i].update(dt, stage)) stage.visitors.splice(i, 1);
  for (const f of Object.values(stage.fx)) f.update(dt);

  // ---- vẽ
  const b = layers.back, m = layers.main, fr = layers.front;
  b.g.setTransform(b.dpr, 0, 0, b.dpr, 0, 0); b.g.clearRect(0, 0, w, h);
  m.g.setTransform(m.dpr, 0, 0, m.dpr, 0, 0); m.g.clearRect(0, 0, w, h);
  fr.g.setTransform(fr.dpr, 0, 0, fr.dpr, 0, 0); fr.g.clearRect(0, 0, w, h);

  stage.fx.wisps.draw(b.g, k);
  stage.fx.back.draw(b.g, k);
  stage.fx.mist.draw(b.g, k);

  for (const v of stage.visitors) if (v.layer !== 'front') v.draw(m.g, stage);
  if (stage.runner) stage.runner.draw(m.g);
  stage.fx.bubbles.draw(m.g);
  stage.fx.debris.draw(m.g);
  stage.fx.sparks.draw(m.g);

  stage.fx.front.draw(fr.g, k);
  for (const v of stage.visitors) if (v.layer === 'front') v.draw(fr.g, stage);
  stage.fx.comics.draw(m.g);

  if (++uiTick % 5 === 0) { meterTick(); sendStatus(false); }
  if (uiTick % 20 === 0) renderPicker();

  if (busy() || now < toastUntil) {
    requestAnimationFrame(frame);
  } else {
    running = false;
    b.g.clearRect(0, 0, w, h); m.g.clearRect(0, 0, w, h); fr.g.clearRect(0, 0, w, h);
    if (!idleSent && !pickerVisible()) { idleSent = true; net.send('ov:idle', {}); }
  }
}

// ------------------------------------------------------------------ khởi động
if (DEMO) {
  // chạy thử không cần app: overlay.html?demo=smoke
  if (params.get('bg') !== 'none') document.documentElement.classList.add('demo');
  stage.settings.picker = true;
  setTimeout(() => useItem(ITEMS[DEMO] ? DEMO : 'smoke'), 200);
  window.__stage = stage;
} else {
  net.connect();
}
renderPicker();
wake();
window.__stage = stage;
setInterval(() => { try { localStorage.setItem('phoi.o2', String(stage.oxygenTank)); } catch {} }, 4000);
