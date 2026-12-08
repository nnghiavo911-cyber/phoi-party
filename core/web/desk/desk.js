// Cửa sổ quản lý: kho đồ, người trong mạng, cài đặt, cập nhật.
import { Net } from '../js/net.js';
import { ITEMS, ORDER } from '../items/index.js';
import { hat } from '../items/art.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const PLATFORM = params.get('platform') || '';
const isMac = PLATFORM === 'darwin';
const AVATARS = ['🤠', '🙂', '😎', '🥸', '🐸', '🐼', '🦊', '🐯', '🐙', '👽', '🤖', '👻', '🦄', '🐲', '🍄', '🌵'];
const KEY_NAMES = { smoke: 'Điếu thuốc', oxygen: 'Mặt nạ oxi', balloon: 'Bóng bay', puff: 'Rít một hơi', hide: 'Cất món đồ / ẩn bảng chọn', main: 'Mở / ẩn cửa sổ này' };
const STATUS = {
  smoke: { inhale: 'đang rít', exhale: 'đang nhả khói', idle: 'cầm điếu thuốc' },
  oxygen: { 'breathe-in': 'đang hít oxi', 'breathe-out': 'đang thở ra', idle: 'cầm mặt nạ oxi' },
  balloon: { blow: 'đang thổi bóng', suck: 'đang hút bóng', giggle: 'đang cười sặc sụa', idle: 'cầm bóng bay' },
};

const state = { you: null, profile: {}, settings: {}, blocked: [], muted: [], target: null, item: null, players: [], welcome: null, update: null };
const net = new Net(() => ({ role: 'desk' }));

hat($('#logoHat').getContext('2d'), 64, 40, 120);
$('#trayWord').textContent = isMac ? 'menu bar' : 'khay hệ thống (góc dưới phải)';

// ------------------------------------------------------------------ điều hướng
function showTab(id) {
  document.querySelectorAll('.nav button').forEach((b) => b.classList.toggle('is-on', b.dataset.tab === id));
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('is-on', t.dataset.tab === id));
}
document.querySelectorAll('.nav button').forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
$('#meCard').onclick = () => showTab('settings');

// ------------------------------------------------------------------ mạng
net.on('welcome', (m) => { state.welcome = m; apply(m); renderAll(); });
net.on('desk', (m) => { apply(m); renderAll(); });
net.on('roster', (m) => { state.players = m.players || []; renderPeople(); });
net.on('update', (m) => { state.update = m.update; renderUpdate(); });
net.on('toast', (m) => toast(m.text));
net.on('desk:tab', (m) => showTab(m.tab));
net.on('event', (m) => {
  const what = { smoke: 'thổi khói sang bạn', oxygen: 'chia oxi cho bạn', balloon: 'chuyền bóng cho bạn', react: 'gửi cảm xúc' }[m.payload?.kind] || 'gửi tương tác';
  toast(`${m.from.name} ${what}`);
});

function apply(m) {
  for (const k of ['you', 'profile', 'settings', 'blocked', 'muted', 'target', 'item']) if (k in m) state[k] = m[k];
  if (m.players) state.players = m.players;
  if (m.update !== undefined) state.update = m.update;
}

function renderAll() { renderMe(); renderCards(); renderPeople(); renderSettings(); renderUpdate(); }

// ------------------------------------------------------------------ hồ sơ
function renderMe() {
  const w = state.welcome || {};
  $('#meAva').textContent = state.profile.avatar || '🤠';
  $('#meName').textContent = state.profile.name || w.hostName || 'Bạn';
  $('#meHost').textContent = w.hostName || '';
}

// ------------------------------------------------------------------ kho đồ
function renderCards() {
  const box = $('#cards');
  const sc = state.settings.shortcuts || {};
  if (!box.children.length) {
    for (const id of ORDER) {
      const def = ITEMS[id];
      const el = document.createElement('article');
      el.className = 'card'; el.dataset.item = id;
      el.innerHTML = `<div class="art"><canvas width="260" height="260"></canvas></div>
        <h3>${def.name}</h3><p>${def.hint}</p>
        <div class="row"><button class="btn use">Dùng</button><span class="kbd"></span></div>`;
      def.icon(el.querySelector('canvas').getContext('2d'), 260);
      el.querySelector('.use').onclick = () => {
        if (state.item === id) net.send('desk:exit', {});
        else net.send('desk:use', { item: id });
      };
      box.appendChild(el);
    }
  }
  box.querySelectorAll('.card').forEach((el) => {
    const on = state.item === el.dataset.item;
    el.classList.toggle('is-on', on);
    el.querySelector('.use').textContent = on ? 'Cất đi' : 'Dùng';
    el.querySelector('.use').classList.toggle('ghost', on);
    el.querySelector('.kbd').textContent = prettyKey(sc[el.dataset.item]);
  });
  $('#exitBtn').hidden = !state.item;
}
$('#exitBtn').onclick = () => net.send('desk:exit', {});

// ------------------------------------------------------------------ người trong mạng
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function statusText(st) {
  if (!st || !st.station) return 'đang rảnh';
  return (STATUS[st.station] || {})[st.action] || 'đang chơi';
}
function renderPeople() {
  const others = state.players.filter((p) => p.id !== state.you);
  $('#peopleCount').textContent = String(others.length);
  const t = state.target;
  const tp = others.find((p) => p.id === t);
  $('#targetName').textContent = t === '*' ? 'Mọi người' : tp ? tp.name : 'chưa chọn';
  $('#targetAll').classList.toggle('on', t === '*');
  const list = $('#people');
  if (!others.length) {
    list.innerHTML = '<li class="empty">Chưa thấy ai khác. Mở Phổi Party trên máy khác cùng Wi‑Fi — các máy sẽ tự thấy nhau. Điện thoại thì quét mã bên dưới.</li>';
    return;
  }
  list.innerHTML = others.map((p) => {
    const blocked = state.blocked.includes(p.id);
    const muted = state.muted.includes(p.id);
    const active = p.status && p.status.action && p.status.action !== 'idle';
    const dev = p.device === 'phone' ? 'điện thoại' : p.device === 'tablet' ? 'máy tính bảng' : p.device === 'desktop' ? 'app' : 'trình duyệt';
    return `<li class="person ${t === p.id ? 'is-target' : ''} ${blocked ? 'is-blocked' : ''}" data-id="${esc(p.id)}">
      <span class="ava ${active ? 'active' : ''}">${esc(p.avatar || '🙂')}</span>
      <div><b>${esc(p.name)}</b> <small>· ${esc(p.hostName || '')} · ${dev}</small><div class="st">${statusText(p.status)}</div></div>
      <div class="acts">
        <button class="btn small ${t === p.id ? 'on' : ''}" data-a="target">${t === p.id ? 'Đang nhận' : 'Chọn nhận'}</button>
        <button class="btn small ghost" data-a="smoke" ${blocked ? 'disabled' : ''}>Thổi khói</button>
        <button class="btn small ghost" data-a="oxygen" ${blocked ? 'disabled' : ''}>Chia oxi</button>
        <button class="btn small ghost" data-a="balloon" ${blocked ? 'disabled' : ''}>Chuyền bóng</button>
        <button class="btn small ghost" data-a="wave" ${blocked ? 'disabled' : ''}>Chào!</button>
        <button class="btn small ghost" data-a="laugh" ${blocked ? 'disabled' : ''}>Ha ha!</button>
        <button class="btn small ${muted ? 'on' : 'ghost'}" data-a="mute">${muted ? 'Đã tắt tiếng' : 'Tắt tiếng'}</button>
        <button class="btn small ${blocked ? 'rust' : 'ghost'}" data-a="block">${blocked ? 'Bỏ chặn' : 'Chặn'}</button>
      </div></li>`;
  }).join('');
}
const PAYLOADS = {
  smoke: { kind: 'smoke', amount: 0.7 },
  oxygen: { kind: 'oxygen', amount: 0.2 },
  balloon: { kind: 'balloon', size: 0.55, hue: 8 },
  wave: { kind: 'react', emoji: '👋' },
  laugh: { kind: 'react', emoji: '😂' },
};
$('#people').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const id = b.closest('.person').dataset.id;
  const a = b.dataset.a;
  if (a === 'target') net.send('desk:target', { id: state.target === id ? null : id });
  else if (a === 'mute') net.send('desk:perm', { id, mute: !state.muted.includes(id) });
  else if (a === 'block') net.send('desk:perm', { id, block: !state.blocked.includes(id) });
  else if (PAYLOADS[a]) { net.send('send', { to: id, payload: PAYLOADS[a] }); toast('Đã gửi'); }
});
$('#targetAll').onclick = () => net.send('desk:target', { id: state.target === '*' ? null : '*' });
$('#targetNone').onclick = () => net.send('desk:target', { id: null });
$('#addPeer').onsubmit = (e) => {
  e.preventDefault();
  const v = $('#addPeerInput').value.trim(); if (!v) return;
  net.send('addPeer', { addr: v }); $('#addPeerInput').value = '';
};

// ------------------------------------------------------------------ cài đặt
const setSetting = (patch) => net.send('desk:settings', { patch });
function renderSettings() {
  const s = state.settings;
  if (!s || !s.shortcuts) return;
  if (document.activeElement !== $('#nameInput')) $('#nameInput').value = state.profile.name || '';
  $('#avatars').innerHTML = AVATARS.map((a) => `<button class="${a === state.profile.avatar ? 'is-on' : ''}">${a}</button>`).join('');
  document.querySelectorAll('#receiveSeg button').forEach((b) => b.classList.toggle('is-on', b.dataset.v === s.receive));
  $('#dnd').checked = !!s.dnd; $('#sound').checked = !!s.sound; $('#picker').checked = !!s.picker;
  for (const k of ['rate', 'scale', 'offsetX', 'offsetY', 'smoke']) if (document.activeElement !== $('#' + k)) $('#' + k).value = s[k];
  $('#rateVal').textContent = s.rate;
  $('#scaleVal').textContent = `${Math.round(s.scale * 100)}%`;
  $('#offXVal').textContent = `${s.offsetX > 0 ? '+' : ''}${Math.round(s.offsetX * 100)}`;
  $('#offYVal').textContent = `${s.offsetY > 0 ? '+' : ''}${Math.round(s.offsetY * 100)}`;
  $('#smokeVal').textContent = `${Math.round(s.smoke * 100)}%`;
  const keys = $('#keys');
  if (!keys.children.length) {
    keys.innerHTML = Object.keys(KEY_NAMES).map((k) => `<label class="key"><span>${KEY_NAMES[k]}</span><input readonly data-k="${k}" /></label>`).join('');
    keys.querySelectorAll('input').forEach(bindKeyInput);
  }
  keys.querySelectorAll('input').forEach((i) => { if (!i.classList.contains('rec')) i.value = prettyKey(s.shortcuts[i.dataset.k]) || '—'; });
  const bl = state.blocked;
  const names = (id) => (state.players.find((p) => p.id === id) || {}).name || id.slice(0, 8);
  $('#blockedList').innerHTML = bl.length ? bl.map((id) => `<span class="chip">Đã chặn: ${esc(names(id))}<button data-id="${esc(id)}" title="Bỏ chặn">×</button></span>`).join('') : '';
}
$('#blockedList').onclick = (e) => { const b = e.target.closest('button'); if (b) net.send('desk:perm', { id: b.dataset.id, block: false }); };
$('#nameInput').addEventListener('change', (e) => net.send('profile', { name: e.target.value.trim() }));
$('#avatars').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) net.send('profile', { avatar: b.textContent }); });
$('#receiveSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setSetting({ receive: b.dataset.v }); });
for (const k of ['dnd', 'sound', 'picker']) $('#' + k).addEventListener('change', (e) => setSetting({ [k]: e.target.checked }));
for (const k of ['rate', 'scale', 'offsetX', 'offsetY', 'smoke']) {
  $('#' + k).addEventListener('input', (e) => { state.settings[k] = Number(e.target.value); renderSettings(); setSetting({ [k]: Number(e.target.value) }); });
}
$('#resetDisplay').onclick = () => setSetting({ scale: 1, offsetX: 0, offsetY: 0, smoke: 1 });

function prettyKey(acc) {
  if (!acc) return '';
  return acc.split('+').map((p) => ({
    CommandOrControl: isMac ? '⌘' : 'Ctrl', Command: '⌘', Control: isMac ? '⌃' : 'Ctrl', Alt: isMac ? '⌥' : 'Alt', Option: '⌥', Shift: isMac ? '⇧' : 'Shift', Space: 'Space',
  }[p] || p)).join(isMac ? '' : '+');
}
function bindKeyInput(input) {
  input.addEventListener('focus', () => { input.classList.add('rec'); input.value = 'Nhấn phím…'; });
  input.addEventListener('blur', () => { input.classList.remove('rec'); renderSettings(); });
  input.addEventListener('keydown', (e) => {
    e.preventDefault();
    if (e.key === 'Escape') { input.blur(); return; }
    if (e.key === 'Backspace' || e.key === 'Delete') { setSetting({ shortcuts: { [input.dataset.k]: '' } }); input.blur(); return; }
    if (['Meta', 'Control', 'Alt', 'Shift'].includes(e.key)) return;
    const mods = [];
    if (e.metaKey || e.ctrlKey) mods.push('CommandOrControl');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (!mods.length) { toast('Cần kèm ít nhất một phím ⌘/Ctrl hoặc ⌥/Alt'); return; }
    let key = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : e.code === 'Space' ? 'Space' : /^F\d+$/.test(e.code) ? e.code : e.key.length === 1 ? e.key.toUpperCase() : null;
    if (!key) return;
    setSetting({ shortcuts: { [input.dataset.k]: [...mods, key].join('+') } });
    input.blur();
  });
}

// ------------------------------------------------------------------ cập nhật
function renderUpdate() {
  const w = state.welcome || {};
  $('#verCore').textContent = w.version || '—';
  $('#verShell').textContent = w.shell || '—';
  if (w.repo && document.activeElement !== $('#repoInput')) $('#repoInput').value = w.repo;
  const u = state.update;
  const text = !u ? 'Tự kiểm tra mỗi 5 phút' : {
    checking: 'Đang kiểm tra…', latest: `Đang dùng bản mới nhất (${u.current})`, downloading: `Đang tải bản ${u.version}…`,
    ready: `Đã cập nhật lên ${u.version}`, needShell: `Bản ${u.version} cần cài lại app (tải bộ cài mới)`,
    error: `Lỗi: ${u.message}`, off: 'Chưa nối GitHub', untrusted: `Đã chặn bản ${u.version}: chữ ký không hợp lệ`,
  }[u.state] || u.state;
  $('#updState').textContent = text;
  $('#updDot').hidden = !(u && (u.state === 'needShell' || u.state === 'untrusted'));
  $('#notes').textContent = w.notes ? `Ghi chú bản này: ${w.notes}` : '';
}
$('#checkBtn').onclick = () => { net.send('checkUpdate'); toast('Đang kiểm tra cập nhật…'); };
$('#repoSave').onclick = () => { const v = $('#repoInput').value.trim(); if (v) net.send('setRepo', { repo: v }); };
$('#releasesBtn').onclick = () => {
  const repo = (state.welcome || {}).repo;
  window.open(repo ? `https://github.com/${repo}/releases/latest` : 'https://github.com', '_blank');
};

// ------------------------------------------------------------------ toast
function toast(text) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = text;
  box.appendChild(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => el.remove(), 3600);
}

net.connect();
