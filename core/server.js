'use strict';
/*
 * Phổi Party — lõi (core)
 * ------------------------------------------------------------
 * Toàn bộ thư mục core/ được tự cập nhật từ GitHub, nên file này
 * CHỈ được dùng module có sẵn của Node. Thư viện ngoài (ws, qrcode)
 * do vỏ app (shell/) truyền vào qua `deps`.
 *
 * Mỗi máy chạy 1 "host":
 *   - HTTP: phục vụ giao diện web (app desktop và điện thoại cùng dùng)
 *   - WS /ws   : người chơi trên máy này (cửa sổ app, điện thoại mở bằng trình duyệt)
 *   - WS /peer : các host khác trong mạng LAN nối vào
 *   - UDP 47801: phát sóng để các máy tự tìm thấy nhau
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const dgram = require('dgram');
const crypto = require('crypto');
const { URL } = require('url');

const DISCOVERY_PORT = 47801;
const APP_TAG = 'phoi-party/1';
const ANNOUNCE_MS = 2000;
const HOST_TTL_MS = 9000;
const MAX_MSG = 8 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
const now = () => Date.now();

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal) continue;
      out.push({ iface: name, address: a.address, netmask: a.netmask });
    }
  }
  return out;
}

function broadcastAddr(address, netmask) {
  const a = address.split('.').map(Number);
  const m = netmask.split('.').map(Number);
  return a.map((v, i) => (v & m[i]) | (~m[i] & 255)).join('.');
}

function create({ deps, dataDir, coreDir, host = {}, port = 47800, log = console.log }) {
  const { WebSocket, WebSocketServer, QRCode } = deps;
  const meta = JSON.parse(fs.readFileSync(path.join(coreDir, 'version.json'), 'utf8'));
  const version = meta.version;
  const webDir = path.join(coreDir, 'web');

  // ---- danh tính máy ----
  fs.mkdirSync(dataDir, { recursive: true });
  const idFile = path.join(dataDir, 'host.json');
  let ident;
  try { ident = JSON.parse(fs.readFileSync(idFile, 'utf8')); } catch { ident = null; }
  if (!ident || !ident.hostId) {
    ident = { hostId: crypto.randomUUID(), name: os.hostname().replace(/\.local$/i, '') };
    fs.writeFileSync(idFile, JSON.stringify(ident, null, 2));
  }
  const hostId = ident.hostId;

  const locals = new Map(); // playerId -> { id, name, avatar, device, status, ws }
  const hosts = new Map(); // hostId -> { hostId, name, addr, port, version, out, inWs, players, lastSeen, manual }
  let server, wssLocal, wssPeer, udp, timers = [], actualPort = port, stopped = false;
  let updateState = null;

  // ---------------------------------------------------------- tiện ích
  const pub = (p) => ({ id: p.id, name: p.name, avatar: p.avatar, device: p.device, status: p.status || null });
  const safeSend = (ws, obj) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      try { ws.send(JSON.stringify(obj)); } catch { /* bỏ qua */ }
    }
  };
  const myUrls = () => lanAddresses().map((a) => `http://${a.address}:${actualPort}`);

  function roster() {
    const list = [];
    for (const p of locals.values()) list.push({ ...pub(p), hostId, hostName: ident.name, local: true });
    for (const h of hosts.values()) {
      for (const p of h.players || []) list.push({ ...p, hostId: h.hostId, hostName: h.name, local: false });
    }
    return list;
  }

  function hostInfo() {
    return { type: 'host', tag: APP_TAG, hostId, name: ident.name, port: actualPort, version, players: [...locals.values()].map(pub) };
  }

  // gom các thay đổi lại, gửi tối đa ~8 lần/giây
  let rosterTimer = null;
  function changed() {
    if (rosterTimer || stopped) return;
    rosterTimer = setTimeout(() => {
      rosterTimer = null;
      const players = roster();
      for (const p of locals.values()) safeSend(p.ws, { type: 'roster', players });
      const info = hostInfo();
      for (const h of hosts.values()) { safeSend(h.out, info); if (h.inWs !== h.out) safeSend(h.inWs, info); }
    }, 120);
  }

  const isOpen = (ws) => ws && ws.readyState === WebSocket.OPEN;
  /** Kênh tới host: ưu tiên kết nối mình mở, không có thì dùng kết nối họ mở tới mình (2 chiều). */
  const link = (h) => (isOpen(h.out) ? h.out : isOpen(h.inWs) ? h.inWs : null);

  function setPlayers(h, list) {
    h.players = (Array.isArray(list) ? list : []).slice(0, 50).map((p) => ({
      id: clip(p.id, 64), name: clip(p.name, 24), avatar: clip(p.avatar, 8), device: clip(p.device, 12), status: p.status || null,
    }));
  }

  function deliverLocal(to, event) {
    if (to === '*') {
      for (const p of locals.values()) if (p.id !== event.from.id) safeSend(p.ws, event);
      return true;
    }
    const p = locals.get(to);
    if (!p) return false;
    safeSend(p.ws, event);
    return true;
  }

  function route(to, event) {
    if (to === '*') {
      deliverLocal('*', event);
      for (const h of hosts.values()) safeSend(link(h), { type: 'route', to: '*', event });
      return true;
    }
    if (deliverLocal(to, event)) return true;
    for (const h of hosts.values()) {
      const l = link(h);
      if ((h.players || []).some((p) => p.id === to) && l) {
        safeSend(l, { type: 'route', to, event });
        return true;
      }
    }
    return false;
  }

  // ---------------------------------------------------------- kết nối giữa các máy
  function upsertHost(info, addr) {
    if (!info || info.tag !== APP_TAG || !info.hostId || info.hostId === hostId) return null;
    let h = hosts.get(info.hostId);
    if (!h) {
      h = { hostId: info.hostId, out: null, inWs: null, players: [], manual: false };
      hosts.set(info.hostId, h);
      log(`[mạng] thấy máy mới: ${info.name} (${addr}:${info.port})`);
    }
    h.name = clip(info.name, 40) || 'Máy lạ';
    h.addr = addr;
    h.port = Number(info.port) || 47800;
    h.version = clip(info.version, 20);
    h.lastSeen = now();
    connectOut(h);
    return h;
  }

  function connectOut(h) {
    if (stopped) return;
    if (h.out && (h.out.readyState === WebSocket.OPEN || h.out.readyState === WebSocket.CONNECTING)) return;
    const ws = new WebSocket(`ws://${h.addr}:${h.port}/peer`, { handshakeTimeout: 4000 });
    h.out = ws;
    ws.on('open', () => safeSend(ws, hostInfo()));
    ws.on('message', (buf) => {
      // host bên kia trả lời danh tính của nó (cần cho kiểu "thêm theo IP")
      let msg; try { msg = JSON.parse(buf); } catch { return; }
      if (msg.type === 'host' && msg.tag === APP_TAG && msg.hostId && msg.hostId !== hostId) {
        if (h.manualKey) {
          hosts.delete(h.manualKey);
          delete h.manualKey;
          const existing = hosts.get(msg.hostId);
          if (existing && existing !== h) { try { ws.close(); } catch {} ; existing.manual = true; existing.lastSeen = now(); return; }
          h.hostId = msg.hostId;
          hosts.set(h.hostId, h);
        }
        h.name = clip(msg.name, 40) || h.name; h.version = clip(msg.version, 20); h.lastSeen = now();
        setPlayers(h, msg.players);
        changed();
      } else if (msg.type === 'route' && msg.event && msg.event.type === 'event') {
        deliverLocal(msg.to, msg.event);
      } else if (msg.type === 'bye') {
        h.players = []; changed();
      }
    });
    ws.on('close', () => {
      if (h.out === ws) h.out = null;
      if (!isOpen(h.inWs) && h.players.length) { h.players = []; changed(); }
      if (!stopped && (h.manual || hosts.get(h.hostId) === h)) setTimeout(() => connectOut(h), 3000);
    });
    ws.on('error', () => { /* sẽ thử lại khi close */ });
  }

  function addManualPeer(addrText) {
    const m = String(addrText || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '').match(/^([\w.-]+)(?::(\d+))?$/);
    if (!m) return false;
    const key = `manual:${m[1]}:${m[2] || 47800}`;
    if (hosts.has(key)) return true;
    const h = { hostId: key, manualKey: key, name: m[1], addr: m[1], port: Number(m[2] || 47800), players: [], manual: true, lastSeen: now(), out: null };
    hosts.set(key, h);
    connectOut(h);
    return true;
  }

  function onPeerConnection(ws, req) {
    const addr = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    let h = null;
    safeSend(ws, hostInfo()); // cho bên kia biết mình là ai
    ws.on('message', (buf) => {
      if (buf.length > MAX_MSG * 8) return;
      let msg; try { msg = JSON.parse(buf); } catch { return; }
      if (msg.type === 'host') {
        h = upsertHost(msg, addr === '::1' ? '127.0.0.1' : addr);
        if (!h) return;
        if (h.inWs !== ws) { h.inWs = ws; safeSend(ws, hostInfo()); }
        setPlayers(h, msg.players);
        changed();
      } else if (msg.type === 'route' && msg.event && msg.event.type === 'event') {
        deliverLocal(msg.to, msg.event);
      } else if (msg.type === 'bye' && h) {
        h.players = []; changed();
      }
    });
    ws.on('close', () => {
      if (h && h.inWs === ws) { h.inWs = null; if (!isOpen(h.out)) { h.players = []; changed(); } }
    });
    ws.on('error', () => {});
  }

  // ---------------------------------------------------------- người chơi trên máy này
  function onLocalConnection(ws) {
    let me = null;
    ws.on('message', (buf) => {
      if (buf.length > MAX_MSG) return;
      let msg; try { msg = JSON.parse(buf); } catch { return; }
      switch (msg.type) {
        case 'hello': {
          const id = clip(msg.clientId, 64) || crypto.randomUUID();
          const old = locals.get(id);
          if (old && old.ws !== ws) { try { old.ws.close(4001, 'replaced'); } catch {} }
          me = { id, name: clip(msg.name, 24) || 'Bạn', avatar: clip(msg.avatar, 8) || '🙂', device: clip(msg.device, 12) || 'web', status: null, ws };
          locals.set(id, me);
          safeSend(ws, {
            type: 'welcome', you: id, version, notes: meta.notes || '', hostId, hostName: ident.name,
            urls: myUrls(), shell: host.shellVersion || null, repo: host.repo || null, update: updateState, canQR: !!QRCode,
          });
          changed();
          break;
        }
        case 'profile':
          if (!me) return;
          if (msg.name != null) me.name = clip(msg.name, 24) || me.name;
          if (msg.avatar != null) me.avatar = clip(msg.avatar, 8) || me.avatar;
          changed();
          break;
        case 'status':
          if (!me) return;
          me.status = msg.status && typeof msg.status === 'object'
            ? { station: clip(msg.status.station, 12), action: clip(msg.status.action, 16), level: Math.max(0, Math.min(1, Number(msg.status.level) || 0)) }
            : null;
          changed();
          break;
        case 'send': {
          if (!me || !msg.payload) return;
          const event = { type: 'event', from: { ...pub(me), hostId, hostName: ident.name }, payload: msg.payload, at: now() };
          const ok = route(clip(msg.to, 64), event);
          if (!ok) safeSend(ws, { type: 'toast', text: 'Không gửi được — người kia vừa rời mạng?' });
          break;
        }
        case 'addPeer':
          safeSend(ws, { type: 'toast', text: addManualPeer(msg.addr) ? `Đang nối tới ${msg.addr}…` : 'Địa chỉ không hợp lệ' });
          break;
        case 'renameHost':
          ident.name = clip(msg.name, 40) || ident.name;
          try { fs.writeFileSync(idFile, JSON.stringify(ident, null, 2)); } catch {}
          changed();
          break;
        case 'setRepo': {
          const r = String(msg.repo || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
          if (!/^[\w.-]+\/[\w.-]+$/.test(r)) { safeSend(ws, { type: 'toast', text: 'Repo phải có dạng ten-tai-khoan/ten-repo' }); break; }
          if (host.setRepo) { host.setRepo(r); safeSend(ws, { type: 'toast', text: `Đã lưu repo ${r} — đang kiểm tra cập nhật…` }); }
          else safeSend(ws, { type: 'toast', text: 'Bản chạy thử này không tự cập nhật' });
          break;
        }
        case 'checkUpdate':
          if (host.checkUpdate) host.checkUpdate(true);
          else safeSend(ws, { type: 'toast', text: 'Bản chạy thử này không tự cập nhật' });
          break;
        case 'ping':
          safeSend(ws, { type: 'pong', t: msg.t });
          break;
      }
    });
    ws.on('close', () => {
      if (me && locals.get(me.id) === me) { locals.delete(me.id); changed(); }
    });
    ws.on('error', () => {});
  }

  // ---------------------------------------------------------- HTTP
  async function onHttp(req, res) {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/api/info') {
      res.writeHead(200, { 'content-type': MIME['.json'], 'cache-control': 'no-store' });
      return res.end(JSON.stringify({ app: APP_TAG, hostId, name: ident.name, version, port: actualPort, urls: myUrls() }));
    }
    if (u.pathname === '/qr.svg') {
      if (!QRCode) { res.writeHead(404); return res.end(); }
      try {
        const svg = await QRCode.toString(clip(u.searchParams.get('u'), 300), { type: 'svg', margin: 1, color: { dark: '#111111', light: '#ffffff' } });
        res.writeHead(200, { 'content-type': MIME['.svg'], 'cache-control': 'no-store' });
        return res.end(svg);
      } catch { res.writeHead(500); return res.end(); }
    }
    let rel = decodeURIComponent(u.pathname);
    if (rel === '/' || rel === '') rel = '/index.html';
    const file = path.normalize(path.join(webDir, rel));
    if (!file.startsWith(path.normalize(webDir + path.sep))) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Không thấy'); }
      res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(data);
    });
  }

  // ---------------------------------------------------------- tìm máy qua UDP
  function startDiscovery() {
    udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udp.on('error', (e) => log('[mạng] UDP lỗi (vẫn dùng được "thêm theo IP"):', e.message));
    udp.on('message', (buf, rinfo) => {
      let msg; try { msg = JSON.parse(buf); } catch { return; }
      if (msg.tag === APP_TAG && msg.hostId !== hostId) upsertHost(msg, rinfo.address);
    });
    udp.bind(DISCOVERY_PORT, () => {
      try { udp.setBroadcast(true); } catch {}
      const announce = () => {
        const buf = Buffer.from(JSON.stringify({ tag: APP_TAG, hostId, name: ident.name, port: actualPort, version }));
        const targets = new Set(['255.255.255.255', '127.0.0.1']);
        for (const a of lanAddresses()) if (a.netmask) targets.add(broadcastAddr(a.address, a.netmask));
        for (const t of targets) udp.send(buf, DISCOVERY_PORT, t, () => {});
      };
      announce();
      timers.push(setInterval(announce, ANNOUNCE_MS));
    });
    // dọn máy đã tắt
    timers.push(setInterval(() => {
      let dirty = false;
      for (const [id, h] of hosts) {
        const alive = isOpen(h.inWs) || isOpen(h.out);
        if (!h.manual && !alive && now() - h.lastSeen > HOST_TTL_MS) {
          hosts.delete(id); try { h.out && h.out.close(); } catch {}
          dirty = true; log(`[mạng] máy rời mạng: ${h.name}`);
        }
      }
      if (dirty) changed();
    }, 3000));
  }

  // ---------------------------------------------------------- vòng đời
  function listen(p, tries = 0) {
    return new Promise((resolve, reject) => {
      const onErr = (e) => {
        server.off('listening', onOk);
        if (e.code === 'EADDRINUSE' && tries < 20) resolve(listen(p + 1, tries + 1));
        else reject(e);
      };
      const onOk = () => { server.off('error', onErr); resolve(p); };
      server.once('error', onErr);
      server.once('listening', onOk);
      server.listen(p, '0.0.0.0');
    });
  }

  async function start() {
    server = http.createServer(onHttp);
    wssLocal = new WebSocketServer({ noServer: true, maxPayload: MAX_MSG });
    wssPeer = new WebSocketServer({ noServer: true, maxPayload: MAX_MSG * 8 });
    wssLocal.on('connection', onLocalConnection);
    wssPeer.on('connection', onPeerConnection);
    server.on('upgrade', (req, sock, head) => {
      const p = new URL(req.url, 'http://x').pathname;
      const target = p === '/ws' ? wssLocal : p === '/peer' ? wssPeer : null;
      if (!target) return sock.destroy();
      target.handleUpgrade(req, sock, head, (ws) => target.emit('connection', ws, req));
    });
    actualPort = await listen(port);
    startDiscovery();
    log(`[core ${version}] chạy ở cổng ${actualPort} — ${myUrls().join(' , ') || 'chưa có mạng LAN'}`);
    return actualPort;
  }

  async function stop(reason = 'restart') {
    stopped = true;
    timers.forEach(clearInterval); timers = [];
    clearTimeout(rosterTimer);
    for (const h of hosts.values()) { safeSend(h.out, { type: 'bye' }); try { h.out && h.out.close(); } catch {} }
    for (const p of locals.values()) { try { p.ws.close(4000, reason); } catch {} }
    try { udp && udp.close(); } catch {}
    await new Promise((r) => {
      try { wssLocal.close(); wssPeer.close(); } catch {}
      if (server.closeAllConnections) server.closeAllConnections();
      server.close(() => r());
      setTimeout(r, 1500);
    });
  }

  function setUpdateState(s) {
    updateState = s;
    for (const p of locals.values()) safeSend(p.ws, { type: 'update', update: s });
  }

  return { start, stop, setUpdateState, get port() { return actualPort; }, version, hostId };
}

module.exports = { create };
