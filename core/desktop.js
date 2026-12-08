'use strict';
/*
 * Phổi Party — phần desktop (chạy trong tiến trình chính của Electron)
 * ------------------------------------------------------------------
 * Ba phần độc lập:
 *   1. Overlay  : mỗi màn hình một cửa sổ trong suốt, luôn nổi, không viền,
 *                 không lấy focus, bấm xuyên qua (trừ chỗ có vật phẩm / bảng chọn).
 *                 Vật phẩm và hiệu ứng vẽ thẳng lên desktop.
 *   2. Quick    : menu bar (macOS) / khay hệ thống (Windows) + phím tắt toàn cục.
 *   3. Main     : cửa sổ quản lý (kho đồ, người trong mạng, cài đặt, cập nhật).
 *                 Không cần mở trong lúc dùng.
 *
 * File này nằm trong core/ nên được tự cập nhật. Electron do vỏ truyền vào,
 * không `require('electron')` trực tiếp.
 */
const path = require('path');

const ITEMS = ['smoke', 'oxygen', 'balloon'];
const ITEM_LABEL = { smoke: 'Điếu thuốc', oxygen: 'Mặt nạ oxi', balloon: 'Bóng bay' };

function create({ electron, api, coreDir, memo = {}, log = console.log }) {
  const { app, BrowserWindow, Tray, Menu, nativeImage, screen, globalShortcut, shell } = electron;
  const isMac = process.platform === 'darwin';

  const overlays = new Map(); // displayId -> { win, id, ready, visible, pending[] }
  let main = null;
  let tray = null;
  let quitting = false;
  let item = null; // vật phẩm đang hiện
  let itemDisplay = null; // trên màn hình nào
  let players = [];
  let shortcutErrors = [];
  const listeners = [];

  const url = (p) => `http://127.0.0.1:${api.port}/${p}`;
  const on = (emitter, ev, fn) => { emitter.on(ev, fn); listeners.push(() => emitter.removeListener(ev, fn)); };

  // ------------------------------------------------------------------ overlay
  function makeOverlay(d) {
    const b = d.bounds;
    const win = new BrowserWindow({
      x: b.x, y: b.y, width: b.width, height: b.height,
      transparent: true,
      backgroundColor: '#00000000',
      frame: false,
      hasShadow: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      focusable: false, // không cướp focus của app đang làm việc
      skipTaskbar: true,
      show: false,
      alwaysOnTop: true,
      enableLargerThanScreen: true,
      roundedCorners: false,
      title: 'Phổi Party Overlay',
      ...(isMac ? { type: 'panel' } : { type: 'toolbar' }),
      webPreferences: {
        contextIsolation: true,
        sandbox: true,
        backgroundThrottling: false,
        autoplayPolicy: 'no-user-gesture-required',
        spellcheck: false,
      },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    try { win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true }); } catch { /* Windows */ }
    win.setIgnoreMouseEvents(true, { forward: true });
    win.setBounds(b);
    const o = { win, id: String(d.id), ready: false, visible: false, pending: [], bounds: b };
    const primary = String(screen.getPrimaryDisplay().id) === o.id ? 1 : 0;
    win.loadURL(url(`overlay.html?display=${encodeURIComponent(o.id)}&primary=${primary}&platform=${process.platform}`));
    win.on('closed', () => { if (overlays.get(o.id) === o) overlays.delete(o.id); });
    win.webContents.on('render-process-gone', () => {
      log('[overlay] renderer dừng — tạo lại');
      overlays.delete(o.id);
      try { win.destroy(); } catch {}
      setTimeout(syncOverlays, 500);
    });
    return o;
  }

  function syncOverlays() {
    const displays = screen.getAllDisplays();
    const ids = new Set(displays.map((d) => String(d.id)));
    for (const [id, o] of overlays) {
      if (!ids.has(id)) { try { o.win.destroy(); } catch {} overlays.delete(id); if (itemDisplay === id) { itemDisplay = null; item = null; } }
    }
    for (const d of displays) {
      const id = String(d.id);
      const o = overlays.get(id);
      if (!o) overlays.set(id, makeOverlay(d));
      else if (JSON.stringify(o.bounds) !== JSON.stringify(d.bounds)) { o.bounds = d.bounds; o.win.setBounds(d.bounds); }
    }
  }

  function cursorDisplay() {
    try { return String(screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id); } catch { return String(screen.getPrimaryDisplay().id); }
  }

  function overlayFor(id) {
    let o = overlays.get(String(id));
    if (!o) { syncOverlays(); o = overlays.get(String(id)) || overlays.values().next().value; }
    return o;
  }

  function show(o) {
    if (!o || o.win.isDestroyed()) return;
    if (!o.visible) {
      o.visible = true;
      o.win.showInactive();
      o.win.setAlwaysOnTop(true, 'screen-saver');
    }
  }

  function hide(o) {
    if (!o || o.win.isDestroyed() || !o.visible) return;
    o.visible = false;
    o.win.setIgnoreMouseEvents(true, { forward: true });
    o.win.hide();
  }

  function sendTo(id, msg) {
    const o = overlayFor(id);
    if (!o) return;
    show(o);
    if (o.ready) api.sendOverlay(o.id, msg);
    else o.pending.push(msg);
  }

  // bảng chọn nổi luôn hiện (nếu bật) trên màn hình chính
  function syncPicker() {
    if (!api.desk.settings.picker) return;
    const o = overlays.get(String(screen.getPrimaryDisplay().id));
    if (o) show(o);
  }

  // ------------------------------------------------------------------ vật phẩm
  function use(id, opts = {}) {
    if (!ITEMS.includes(id)) return;
    if (opts.toggle && item === id) { exitItem(); return; }
    const d = String(opts.display || (item && itemDisplay) || cursorDisplay());
    if (itemDisplay && itemDisplay !== d) api.sendOverlay(itemDisplay, { type: 'ov:exit' });
    sendTo(d, { type: 'ov:use', item: id, opts: { size: opts.size, hue: opts.hue, from: opts.from } });
    item = id; itemDisplay = d;
    if (!opts.keepMain) hideMain();
    refreshMenu();
  }

  function exitItem() {
    if (itemDisplay) api.sendOverlay(itemDisplay, { type: 'ov:exit' });
  }

  function puff() {
    if (item !== 'smoke') { use('smoke', { keepMain: true }); setTimeout(() => sendTo(itemDisplay, { type: 'ov:puff' }), 650); return; }
    sendTo(itemDisplay, { type: 'ov:puff' });
  }

  function receive(msg) {
    const d = item && itemDisplay ? itemDisplay : cursorDisplay();
    sendTo(d, { ...msg, type: 'ov:receive' });
  }

  // ------------------------------------------------------------------ cửa sổ quản lý
  function createMain() {
    main = new BrowserWindow({
      width: 1080, height: 740, minWidth: 760, minHeight: 540,
      show: false,
      backgroundColor: '#211b16',
      title: 'Phổi Party',
      titleBarStyle: isMac ? 'hiddenInset' : 'default',
      autoHideMenuBar: true,
      webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false },
    });
    main.webContents.setWindowOpenHandler(({ url: u }) => { shell.openExternal(u); return { action: 'deny' }; });
    main.loadURL(url(`desk.html?platform=${process.platform}`));
    main.on('close', (e) => { if (!quitting) { e.preventDefault(); main.hide(); } });
    main.on('closed', () => { main = null; });
  }

  function showMain(tab) {
    if (!main || main.isDestroyed()) createMain();
    const go = () => { main.show(); main.focus(); if (tab) api.sendDesk({ type: 'desk:tab', tab }); };
    if (main.webContents.isLoading()) main.once('ready-to-show', go); else go();
  }

  function hideMain() {
    if (main && !main.isDestroyed() && main.isVisible()) main.hide();
  }

  // ------------------------------------------------------------------ menu bar / khay
  function trayImage() {
    const img = nativeImage.createFromPath(path.join(coreDir, 'assets', isMac ? 'trayTemplate.png' : 'tray.png'));
    if (isMac) img.setTemplateImage(true);
    return img;
  }

  function refreshMenu() {
    if (!tray || tray.isDestroyed()) return;
    const desk = api.desk;
    const s = desk.settings;
    const acc = (k) => (s.shortcuts[k] ? { accelerator: s.shortcuts[k], registerAccelerator: false } : {});
    const others = players.filter((p) => p.id !== desk.id && !desk.blocked.includes(p.id));
    const target = desk.target;
    const targetName = target === '*' ? 'Mọi người' : (others.find((p) => p.id === target) || {}).name;
    const canSend = !!targetName;
    const quick = (label, payload) => ({ label, enabled: canSend, click: () => api.sendAs(target, payload) });

    const menu = Menu.buildFromTemplate([
      { label: 'Phổi Party', enabled: false },
      ...ITEMS.map((id) => ({
        label: ITEM_LABEL[id], type: 'checkbox', checked: item === id, ...acc(id),
        click: () => use(id, { toggle: true }),
      })),
      { label: 'Rít một hơi', ...acc('puff'), click: puff },
      { label: 'Cất vật phẩm', enabled: !!item, ...acc('hide'), click: exitItem },
      { type: 'separator' },
      {
        label: targetName ? `Người nhận: ${targetName}` : 'Người nhận',
        submenu: [
          { label: 'Không ai', type: 'radio', checked: !target, click: () => api.setTarget(null) },
          { label: 'Mọi người', type: 'radio', checked: target === '*', enabled: others.length > 0, click: () => api.setTarget('*') },
          ...(others.length ? [{ type: 'separator' }] : []),
          ...others.map((p) => ({
            label: `${p.name}${p.hostName ? ` — ${p.hostName}` : ''}`, type: 'radio', checked: target === p.id,
            click: () => api.setTarget(p.id),
          })),
        ],
      },
      {
        label: 'Gửi nhanh', enabled: canSend,
        submenu: [
          quick('Thổi khói sang', { kind: 'smoke', amount: 0.7 }),
          quick('Chia 20% oxi', { kind: 'oxygen', amount: 0.2 }),
          quick('Chuyền bóng', { kind: 'balloon', size: 0.55, hue: 8 }),
          { type: 'separator' },
          quick('Chào!', { kind: 'react', emoji: '👋' }),
          quick('Ha ha!', { kind: 'react', emoji: '😂' }),
          quick('Thả tim', { kind: 'react', emoji: '❤️' }),
        ],
      },
      { type: 'separator' },
      { label: 'Bảng chọn nổi', type: 'checkbox', checked: !!s.picker, click: (mi) => api.patchSettings({ picker: mi.checked }) },
      { label: 'Không làm phiền', type: 'checkbox', checked: !!s.dnd, click: (mi) => api.patchSettings({ dnd: mi.checked }) },
      { type: 'separator' },
      { label: 'Mở Phổi Party…', ...acc('main'), click: () => showMain() },
      { label: 'Thoát', accelerator: 'CommandOrControl+Q', registerAccelerator: false, click: () => { quitting = true; app.quit(); } },
    ]);
    tray.setContextMenu(menu);
    tray.setToolTip(item ? `Phổi Party — ${ITEM_LABEL[item]}` : 'Phổi Party');
  }

  // ------------------------------------------------------------------ phím tắt
  let lastShortcuts = '';
  function registerShortcuts() {
    lastShortcuts = JSON.stringify(api.desk.settings.shortcuts);
    globalShortcut.unregisterAll();
    shortcutErrors = [];
    const s = api.desk.settings.shortcuts;
    const actions = {
      smoke: () => use('smoke', { toggle: true }),
      oxygen: () => use('oxygen', { toggle: true }),
      balloon: () => use('balloon', { toggle: true }),
      puff,
      hide: () => { if (item) exitItem(); else if (api.desk.settings.picker) api.patchSettings({ picker: false }); },
      main: () => { if (main && main.isVisible() && main.isFocused()) hideMain(); else showMain(); },
    };
    for (const [k, fn] of Object.entries(actions)) {
      const accel = s[k];
      if (!accel) continue;
      try {
        if (!globalShortcut.register(accel, fn)) shortcutErrors.push(accel);
      } catch {
        shortcutErrors.push(accel);
      }
    }
    if (shortcutErrors.length) {
      log('[phím tắt] không đăng ký được:', shortcutErrors.join(', '));
      api.sendDesk({ type: 'toast', text: `Phím tắt đang bị app khác dùng hoặc không hợp lệ: ${shortcutErrors.join(', ')}` });
    }
  }

  // ------------------------------------------------------------------ vòng đời
  async function start() {
    on(app, 'before-quit', () => { quitting = true; });
    on(screen, 'display-added', syncOverlays);
    on(screen, 'display-removed', syncOverlays);
    on(screen, 'display-metrics-changed', syncOverlays);
    syncOverlays();

    tray = new Tray(trayImage());
    tray.setIgnoreDoubleClickEvents?.(true);
    if (!isMac) tray.on('click', () => tray.popUpContextMenu());
    players = api.roster();
    refreshMenu();
    registerShortcuts();

    syncPicker();
    if (memo.mainVisible !== false) showMain();
    log(`[desktop] overlay trên ${overlays.size} màn hình, menu bar sẵn sàng`);
  }

  function stop() {
    memo.mainVisible = !!(main && !main.isDestroyed() && main.isVisible());
    listeners.splice(0).forEach((off) => off());
    try { globalShortcut.unregisterAll(); } catch {}
    try { tray && tray.destroy(); } catch {}
    tray = null;
    for (const o of overlays.values()) { try { o.win.destroy(); } catch {} }
    overlays.clear();
    if (main && !main.isDestroyed()) { try { main.destroy(); } catch {} }
    main = null;
  }

  return {
    start, stop, use, exitItem, puff, receive, showMain, hideMain,
    get item() { return item; },
    overlayReady(id) {
      const o = overlays.get(String(id));
      if (!o) return;
      o.ready = true;
      const q = o.pending.splice(0);
      for (const m of q) api.sendOverlay(o.id, m);
    },
    setInteractive(id, interactive) {
      const o = overlays.get(String(id));
      if (o && !o.win.isDestroyed()) o.win.setIgnoreMouseEvents(!interactive, { forward: true });
    },
    overlayIdle(id) {
      if (String(id) === itemDisplay && item) return;
      if (api.desk.settings.picker && String(id) === String(screen.getPrimaryDisplay().id)) return;
      hide(overlays.get(String(id)));
    },
    itemChanged(id, displayId) {
      if (id) { item = id; itemDisplay = String(displayId); }
      else if (String(displayId) === itemDisplay) { item = null; itemDisplay = null; }
      refreshMenu();
    },
    rosterChanged(list) { players = list; refreshMenu(); },
    settingsChanged(s) {
      if (JSON.stringify(s.shortcuts) !== lastShortcuts) registerShortcuts();
      syncPicker();
      refreshMenu();
    },
  };
}

module.exports = { create, ITEMS };
