'use strict';
/*
 * Vỏ Electron: chạy lõi + tự cập nhật. Lõi (core/desktop.js) tự mở overlay,
 * menu bar/khay hệ thống, phím tắt và cửa sổ quản lý — nên phần lớn thay đổi
 * giao diện được tự cập nhật mà không cần cài lại app.
 */
const electron = require('electron');
const { app, BrowserWindow, shell, session, Menu, systemPreferences } = electron;
const { boot } = require('./bootstrap');

// chạy thử song song với bản đã cài: PHOI_USER_DIR=/thu-muc npm start
if (process.env.PHOI_USER_DIR) app.setPath('userData', process.env.PHOI_USER_DIR);

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

// overlay trong suốt cần GPU compositing; tắt throttling khi cửa sổ ẩn
app.commandLine.appendSwitch('disable-renderer-backgrounding');

let runtime = null;
let legacyWin = null;

const desktop = () => runtime && runtime.core && runtime.core.desktop;

// Lõi cũ (không có desktop.js) -> mở cửa sổ kiểu cũ như bản 1.0
function legacyWindow(port) {
  if (legacyWin) { legacyWin.loadURL(`http://127.0.0.1:${port}/?app=desktop&platform=${process.platform}`); return; }
  legacyWin = new BrowserWindow({
    width: 1280, height: 820, minWidth: 380, minHeight: 560, backgroundColor: '#0e0d0c', title: 'Phổi Party',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  legacyWin.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  legacyWin.loadURL(`http://127.0.0.1:${port}/?app=desktop&platform=${process.platform}`);
  legacyWin.on('closed', () => { legacyWin = null; });
}

app.on('second-instance', () => {
  if (desktop()) desktop().showMain();
  else if (legacyWin) { if (legacyWin.isMinimized()) legacyWin.restore(); legacyWin.focus(); }
});

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media' || perm === 'notifications'));
  if (process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
    systemPreferences.askForMediaAccess('microphone').catch(() => {});
  }
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);

  runtime = await boot({
    userDir: app.getPath('userData'),
    shellVersion: app.getVersion(),
    electron,
    onQuit: () => app.quit(),
    onCoreReady: (port) => {
      // lõi mới tự mở lại overlay + cửa sổ; chỉ lõi cũ mới cần cửa sổ kiểu cũ
      setImmediate(() => { if (!desktop()) legacyWindow(port); else if (legacyWin) legacyWin.destroy(); });
    },
  });
  app.on('activate', () => { if (desktop()) desktop().showMain(); else if (!legacyWin) legacyWindow(runtime.port); });
});

// app sống ở menu bar / khay: đóng hết cửa sổ không thoát
app.on('window-all-closed', () => { if (!desktop() && process.platform !== 'darwin') app.quit(); });
app.on('before-quit', async (e) => {
  if (runtime) { e.preventDefault(); const r = runtime; runtime = null; await r.stop().catch(() => {}); app.quit(); }
});
