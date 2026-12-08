import { Net } from './net.js';
import { HoldInput, BlowDetector } from './input.js';
import * as sfx from './audio.js';
import { Smoke, Floaters, rand } from './fx.js';
import { SmokeStation } from './stations/smoke.js';
import { OxygenStation } from './stations/oxygen.js';
import { BalloonStation, drawBalloon } from './stations/balloon.js';

const $ = (s) => document.querySelector(s);
const AVATARS = ['🙂', '😎', '🤠', '🥸', '🐸', '🐼', '🦊', '🐯', '🐙', '👽', '🤖', '👻', '🦄', '🐲', '🍄', '🌵'];
const STATUS_TEXT = {
  smoke: { inhale: 'đang rít', exhale: 'đang nhả khói', idle: 'ở trạm Khói' },
  oxygen: { 'breathe-in': 'đang hít oxi', 'breathe-out': 'đang thở ra', idle: 'ở trạm Oxi' },
  balloon: { blow: 'đang thổi bóng', suck: 'đang hút bóng', giggle: 'đang cười sặc sụa', idle: 'ở trạm Bóng' },
};
const STATION_ICON = { smoke: '🚬', oxygen: '🫁', balloon: '🎈' };
const params = new URLSearchParams(location.search);
const isDesktopApp = params.get('app') === 'desktop';
if (isDesktopApp && params.get('platform') === 'darwin') document.documentElement.classList.add('is-mac-app');
if (isDesktopApp) $('#app').classList.toggle('is-mac-app', params.get('platform') === 'darwin');

// ------------------------------------------------------------------ danh tính
const store = {
  get: (k, d) => { try { return localStorage.getItem('phoi.' + k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('phoi.' + k, v); } catch {} },
};
let clientId = store.get('clientId');
if (!clientId) { clientId = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); store.set('clientId', clientId); }
const me = {
  name: store.get('name', ''),
  avatar: store.get('avatar', AVATARS[(Math.random() * AVATARS.length) | 0]),
};
const device = isDesktopApp ? 'desktop' : /iPhone|Android.+Mobile/i.test(navigator.userAgent) ? 'phone' : /iPad|Android/i.test(navigator.userAgent) ? 'tablet' : 'web';

// ------------------------------------------------------------------ app state
const canvas = $('#fx');
const g = canvas.getContext('2d');
const stage = $('#stage');
const appEl = $('#app');

const app = {
  size: { w: 1, h: 1 },
  floaters: new Floaters(),
  players: [],
  targetId: null,
  holding: false,
  shakeT: 0,
  get sendOnRelease() { return this.hasTarget(); },
  hasTarget() {
    if (!this.targetId) return false;
    if (this.targetId === '*') return this.players.some((p) => p.id !== clientId);
    return this.players.some((p) => p.id === this.targetId);
  },
  sendToTarget(payload) {
    if (!this.hasTarget()) return;
    net.send('send', { to: this.targetId, payload });
  },
  toast,
  shake(s) { this.shakeT = Math.max(this.shakeT, s); },
  refreshDock,
};

const stations = {
  smoke: new SmokeStation(app),
  oxygen: new OxygenStation(app),
  balloon: new BalloonStation(app),
};
let station = stations[store.get('station', 'smoke')] || stations.smoke;

// lớp hiệu ứng từ người khác gửi tới
const incoming = new Smoke('228,222,216', 900);
let incomingFlow = null;
const visitors = [];

// ------------------------------------------------------------------ mạng
const net = new Net(() => ({ clientId, name: me.name || 'Bạn', avatar: me.avatar, device }));
let welcome = null;

net.on('welcome', (m) => {
  welcome = m;
  $('#conn').hidden = true;
  $('#aboutVersion').textContent = `${m.version}${m.shell ? ` · vỏ ${m.shell}` : ''}`;
  $('#aboutHost').textContent = m.hostName;
  if (m.repo) $('#repoInput').value = m.repo;
  const url = (m.urls && m.urls[0]) || location.origin;
  $('#inviteUrl').textContent = url;
  if (m.canQR) { const img = $('#inviteQr'); img.src = `/qr.svg?u=${encodeURIComponent(url)}`; img.hidden = false; }
  if (m.update) showUpdate(m.update);
  sendStatus(true);
});
net.on('roster', (m) => { app.players = m.players; renderPeople(); refreshDock(); });
net.on('event', (m) => onEvent(m.from, m.payload));
net.on('toast', (m) => toast(m.text));
net.on('update', (m) => showUpdate(m.update, true));
net.on('close', () => { if (welcome) $('#conn').hidden = false; });

// ------------------------------------------------------------------ giữ / thả
const hold = new HoldInput({
  button: $('#holdBtn'),
  onStart: () => { sfx.unlock(); app.holding = true; station.holdStart?.(); sendStatus(true); },
  onEnd: (d) => { app.holding = false; station.holdEnd?.(d); sendStatus(true); refreshDock(); },
});
let blow = null;

// ------------------------------------------------------------------ giao diện
function setStation(id) {
  if (station.id === id) return;
  station.leave?.();
  hold.release('pointer'); hold.release('key');
  station = stations[id];
  store.set('station', id);
  appEl.dataset.station = id;
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('is-on', t.dataset.go === id));
  $('#stTitle').textContent = station.title;
  $('#stHint').textContent = station.hint;
  const ctl = $('#stControls'); ctl.innerHTML = '';
  station.controls?.(ctl);
  refreshDock(); renderStats(true); sendStatus(true);
}
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => setStation(t.dataset.go)));

function refreshDock() {
  const sec = station.secondary;
  const sb = $('#secondaryBtn');
  sb.textContent = sec ? sec.label : ''; sb.hidden = !sec;
  const s = station.send;
  const btn = $('#sendBtn');
  btn.textContent = s ? s.label : ''; btn.hidden = !s;
  btn.disabled = !(s && s.enabled);
  btn.title = app.hasTarget() ? '' : 'Chọn một người bên phải trước';
  $('#holdLabel').textContent = station.id === 'balloon' ? (station.mode === 'blow' ? 'THỔI' : 'HÚT') : station.id === 'oxygen' ? 'HÍT' : 'RÍT';
}
$('#secondaryBtn').addEventListener('click', () => { sfx.unlock(); station.secondary?.onClick(); refreshDock(); });
$('#sendBtn').addEventListener('click', () => { sfx.unlock(); const s = station.send; if (s && s.enabled) s.onClick(); refreshDock(); });

let lastStats = '';
function renderStats(force) {
  const html = station.stats().map((s) => `<div class="stat"><span>${s.label}</span><b>${s.value}<small>${s.unit}</small></b></div>`).join('');
  if (force || html !== lastStats) { $('#stStats').innerHTML = html; lastStats = html; }
}

// ---- người trong mạng
function statusText(st) {
  if (!st || !st.station) return 'vừa vào';
  return `${STATION_ICON[st.station] || ''} ${(STATUS_TEXT[st.station] || {})[st.action] || ''}`;
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function renderPeople() {
  const list = $('#peopleList');
  const others = app.players.filter((p) => p.id !== clientId);
  const mine = app.players.find((p) => p.id === clientId);
  const ordered = mine ? [mine, ...others] : others;
  $('#peopleCount').textContent = String(app.players.length || 1);
  if (app.targetId && app.targetId !== '*' && !others.some((p) => p.id === app.targetId)) setTarget(null);
  list.innerHTML = ordered.map((p) => {
    const isMe = p.id === clientId;
    const st = p.status || {};
    const active = st.action && st.action !== 'idle';
    const lv = (st.level || 0).toFixed(2);
    const dev = p.device === 'phone' ? '📱' : p.device === 'tablet' ? '📲' : '';
    return `<li class="person ${isMe ? 'is-me' : ''} ${app.targetId === p.id ? 'is-target' : ''}" data-id="${esc(p.id)}" style="--lv:${lv}">
      <div class="p-ava ${active ? 'is-active' : ''}">${esc(p.avatar || '🙂')}</div>
      <div><div class="p-name">${esc(p.name)}${isMe ? ' <small>(bạn)</small>' : ` <small>${dev} ${esc(p.hostName || '')}</small>`}</div>
        <div class="p-status">${statusText(st)}${active ? '<span class="p-meter"><i></i></span>' : ''}</div></div>
      ${isMe ? '' : `<div class="p-acts">
        <button data-react="👋" title="Vẫy tay">👋</button><button data-react="😂" title="Cười">😂</button>
        <button data-react="❤️" title="Thả tim">❤️</button><button data-react="🔥" title="Cháy">🔥</button></div>`}
    </li>`;
  }).join('') + (others.length ? '' : `<li class="people-empty">Chưa thấy ai khác. Mở Phổi Party trên máy khác cùng Wi‑Fi — các máy sẽ tự thấy nhau. Điện thoại thì quét mã bên dưới.</li>`);
}

$('#peopleList').addEventListener('click', (e) => {
  const li = e.target.closest('.person'); if (!li || li.classList.contains('is-me')) return;
  const r = e.target.closest('[data-react]');
  if (r) { sfx.unlock(); net.send('send', { to: li.dataset.id, payload: { kind: 'react', emoji: r.dataset.react } }); sfx.blip(700, 0.06, 0.06); return; }
  setTarget(app.targetId === li.dataset.id ? null : li.dataset.id);
});
$('#allBtn').addEventListener('click', () => setTarget(app.targetId === '*' ? null : '*'));
$('#targetClear').addEventListener('click', () => setTarget(null));

function setTarget(id) {
  app.targetId = id;
  const chip = $('#targetChip');
  if (!id) chip.hidden = true;
  else {
    chip.hidden = false;
    const p = app.players.find((x) => x.id === id);
    $('#targetWho').textContent = id === '*' ? '👥 Mọi người' : p ? `${p.avatar} ${p.name}` : '…';
  }
  $('#allBtn').classList.toggle('is-on', id === '*');
  document.querySelectorAll('.person').forEach((li) => li.classList.toggle('is-target', li.dataset.id === id));
  refreshDock();
  if (id && window.matchMedia('(max-width: 860px)').matches) appEl.classList.remove('people-open');
}

$('#peopleToggle').addEventListener('click', () => appEl.classList.toggle('people-open'));
stage.addEventListener('pointerdown', (e) => { if (!e.target.closest('.dock')) appEl.classList.remove('people-open'); });

$('#addPeer').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#addPeerInput').value.trim(); if (!v) return;
  net.send('addPeer', { addr: v }); $('#addPeerInput').value = '';
});

// ---- hồ sơ
function openProfile() {
  $('#meName').value = me.name;
  const grid = $('#avatarGrid');
  grid.innerHTML = AVATARS.map((a) => `<button type="button" class="${a === me.avatar ? 'is-on' : ''}">${a}</button>`).join('');
  grid.querySelectorAll('button').forEach((b) => b.onclick = () => { me.avatar = b.textContent; grid.querySelectorAll('button').forEach((x) => x.classList.toggle('is-on', x === b)); });
  $('#meSheet').showModal();
}
$('#meBtn').addEventListener('click', openProfile);
$('#meSheet').addEventListener('close', () => {
  me.name = $('#meName').value.trim() || me.name || 'Bạn';
  store.set('name', me.name); store.set('avatar', me.avatar);
  $('#meAvatar').textContent = me.avatar;
  net.send('profile', { name: me.name, avatar: me.avatar });
});
$('#repoSave').addEventListener('click', () => { const v = $('#repoInput').value.trim(); if (v) net.send('setRepo', { repo: v }); });
$('#checkUpdateBtn').addEventListener('click', () => { net.send('checkUpdate'); toast('Đang kiểm tra cập nhật…'); });

// ---- âm thanh + micro
function syncSoundBtn() { $('#soundBtn').classList.toggle('is-off', !sfx.isEnabled()); }
$('#soundBtn').addEventListener('click', () => { sfx.unlock(); sfx.setEnabled(!sfx.isEnabled()); syncSoundBtn(); });
syncSoundBtn();
$('#micBtn').addEventListener('click', async () => {
  const btn = $('#micBtn');
  if (blow && blow.on) { blow.stop(); btn.classList.remove('is-on'); return; }
  if (!BlowDetector.supported()) {
    toast(window.isSecureContext ? 'Trình duyệt này không cho dùng micro' : 'Điện thoại chỉ dùng được micro qua https — cứ giữ nút là được 👍');
    return;
  }
  try {
    blow = new BlowDetector(hold, $('#micLevel'));
    await blow.start();
    btn.classList.add('is-on');
    toast('Micro bật — thổi vào micro để thổi/rít');
  } catch { toast('Không mở được micro (chưa cho phép?)'); }
});

// ---- cập nhật
function showUpdate(u, live) {
  const pill = $('#updatePill');
  if (!u) { pill.hidden = true; return; }
  const text = {
    checking: null,
    latest: null,
    downloading: `Đang tải bản ${u.version}…`,
    ready: `Đã cập nhật ${u.version} ✓`,
    needShell: `Bản ${u.version} cần cài lại app`,
    error: null,
    off: null,
  }[u.state];
  if (live && u.state === 'latest') toast(`Bạn đang dùng bản mới nhất (${u.current})`);
  if (live && u.state === 'error') toast(`Không kiểm tra được: ${u.message}`);
  if (live && u.state === 'off') toast('Bản này chưa nối với GitHub nên không tự cập nhật');
  pill.hidden = !text; if (text) pill.textContent = text;
  const rel = welcome && welcome.repo ? `https://github.com/${welcome.repo}/releases/latest` : 'https://github.com';
  pill.onclick = u.state === 'needShell' ? () => window.open(rel, '_blank') : null;
}

// ------------------------------------------------------------------ sự kiện từ người khác
function onEvent(from, p) {
  if (!p || !from) return;
  const { w, h } = app.size;
  const who = `${from.avatar} ${from.name}`;
  switch (p.kind) {
    case 'smoke': {
      const amt = Math.max(0.1, Math.min(1, Number(p.amount) || 0.5));
      incomingFlow = { t: 0.6 + amt * 1.6, power: amt };
      toast(`💨 ${who} vừa thổi khói vào mặt bạn! (vẩy chuột/vuốt để xua)`);
      sfx.whoosh(1.2 + amt, 0.3, 1600, 300);
      setTimeout(() => app.floaters.add('khụ khụ', rand(w * 0.3, w * 0.7), h * 0.6, { size: 26, color: '#d8d2cc' }), 900);
      break;
    }
    case 'oxygen':
      stations.oxygen.receiveOxygen(Number(p.amount) || 0.2);
      toast(`🫧 ${who} chia cho bạn ${Math.round((Number(p.amount) || 0.2) * 100)}% bình oxi`);
      sfx.ding();
      break;
    case 'balloon':
      visitors.push({ x: rand(w * 0.25, w * 0.75), y: h + 200, vy: -rand(55, 80), size: Math.max(0.15, Math.min(1, Number(p.size) || 0.5)), hue: Number(p.hue) || 200, from: from.name, t: 0 });
      toast(`🎈 ${who} chuyền cho bạn một quả bóng — bấm vào để bắt!`);
      sfx.ding();
      break;
    case 'react': {
      const e = String(p.emoji || '👋').slice(0, 4);
      for (let i = 0; i < 9; i++) app.floaters.add(e, rand(w * 0.2, w * 0.8), h * rand(0.55, 0.9), { size: rand(34, 64), vy: rand(-160, -80), life: rand(1.8, 2.8) });
      toast(`${e} từ ${who}`);
      sfx.blip(900, 0.08, 0.06);
      break;
    }
  }
}

// bắt bóng + xua khói
stage.addEventListener('pointerdown', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  for (let i = visitors.length - 1; i >= 0; i--) {
    const v = visitors[i];
    const rad = 26 + v.size * 150;
    if (Math.hypot(x - v.x, y - v.y) < rad * 1.1) {
      visitors.splice(i, 1);
      sfx.unlock(); sfx.ding();
      setStation('balloon');
      stations.balloon.newBalloon(v.size, v.hue);
      stations.balloon.giftFrom = `từ ${v.from}`;
      toast(`Bắt được bóng của ${v.from}! Chuyển sang Hút bóng nếu muốn 😏`);
      refreshDock();
      return;
    }
  }
});
let lastMove = null;
stage.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  if (lastMove) {
    const sp = Math.hypot(x - lastMove.x, y - lastMove.y);
    if (sp > 2) {
      incoming.push(x, y, 140, sp * 14);
      if (station.smoke) station.smoke.push(x, y, 100, sp * 8);
    }
  }
  lastMove = { x, y };
});
stage.addEventListener('pointerleave', () => { lastMove = null; });

// ------------------------------------------------------------------ trạng thái gửi cho người khác
let lastStatus = { k: '', t: 0, lv: 0 };
function sendStatus(force) {
  const st = station.status();
  const k = station.id + ':' + st.action;
  const t = performance.now();
  if (force || k !== lastStatus.k || (t - lastStatus.t > 350 && Math.abs(st.level - lastStatus.lv) > 0.06)) {
    net.send('status', { status: { station: station.id, action: st.action, level: st.level } });
    lastStatus = { k, t, lv: st.level };
  }
}

// ------------------------------------------------------------------ toast
function toast(text) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, 3600);
}

// ------------------------------------------------------------------ vòng lặp vẽ
let dpr = 1;
function resize() {
  const r = stage.getBoundingClientRect();
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
  app.size = { w: r.width, h: r.height };
}
new ResizeObserver(resize).observe(stage);
resize();

let last = performance.now();
let uiTick = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const { w, h } = app.size;

  station.update(dt, app.holding);
  // cập nhật luôn trạm đang ẩn cho mọi thứ tự hồi (độ phê giảm dần…)
  for (const s of Object.values(stations)) if (s !== station && s.idleUpdate) s.idleUpdate(dt);

  if (incomingFlow) {
    incomingFlow.t -= dt;
    const n = Math.ceil(6 * incomingFlow.power);
    for (let i = 0; i < n; i++) incoming.emit(-20, rand(h * 0.1, h * 0.95), { vx: rand(260, 480) * (0.5 + incomingFlow.power), vy: rand(-40, 10), r: 30, grow: 70, life: 4.5, alpha: 0.5, spread: 40, drag: 0.975, lift: 4 });
    if (incomingFlow.t <= 0) incomingFlow = null;
  }
  incoming.update(dt);
  app.floaters.update(dt);
  for (let i = visitors.length - 1; i >= 0; i--) {
    const v = visitors[i]; v.t += dt; v.y += v.vy * dt; v.x += Math.sin(v.t * 0.8) * 20 * dt;
    if (v.y < -320) visitors.splice(i, 1);
  }

  // vẽ
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const warp = stations.balloon.giggle;
  g.save();
  if (app.shakeT > 0) { app.shakeT -= dt; const s = app.shakeT * 18; g.translate(rand(-s, s), rand(-s, s)); }
  if (warp > 0.05) {
    const t = now / 1000;
    g.translate(w / 2, h / 2);
    g.rotate(Math.sin(t * 1.3) * 0.04 * warp);
    g.transform(1, Math.sin(t * 1.7) * 0.05 * warp, Math.cos(t * 1.1) * 0.05 * warp, 1, 0, 0);
    g.scale(1 + Math.sin(t * 2.1) * 0.03 * warp, 1 + Math.cos(t * 1.9) * 0.03 * warp);
    g.translate(-w / 2, -h / 2);
  }
  station.draw(g, w, h);
  for (const v of visitors) drawBalloon(g, v.x, v.y, v.size, v.hue, v.t, 0, `từ ${v.from}`);
  incoming.draw(g, 1);
  app.floaters.draw(g);
  g.restore();
  stage.style.filter = warp > 0.05 ? `hue-rotate(${Math.sin(now / 900) * 70 * warp}deg) saturate(${1 + warp * 0.6})` : '';

  // HUD
  appEl.style.setProperty('--lung', station.lung.toFixed(3));
  if (++uiTick % 6 === 0) { renderStats(); sendStatus(false); }
  if (uiTick % 30 === 0) refreshDock();
  requestAnimationFrame(frame);
}

// cho trạm Bóng tự giảm "độ phê" khi đang ở trạm khác
stations.balloon.idleUpdate = (dt) => { stations.balloon.giggle = Math.max(0, stations.balloon.giggle - dt * 0.05); };

// ------------------------------------------------------------------ khởi động
$('#meAvatar').textContent = me.avatar;
appEl.dataset.station = station.id;
document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('is-on', t.dataset.go === station.id));
$('#stTitle').textContent = station.title;
$('#stHint').textContent = station.hint;
station.controls?.($('#stControls'));
refreshDock(); renderStats(true); renderPeople();
net.connect();
requestAnimationFrame(frame);
document.addEventListener('pointerdown', () => sfx.unlock(), { once: true });
if (!me.name) { me.name = `Phổi ${['Hồng', 'Xanh', 'Thép', 'Mây', 'Lửa', 'Bạc'][(Math.random() * 6) | 0]} ${(Math.random() * 90 + 10) | 0}`; setTimeout(openProfile, 300); }
