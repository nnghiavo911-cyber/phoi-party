'use strict';
/* Vỏ Electron: mở cửa sổ app, chạy lõi, tự cập nhật. */
const { app, BrowserWindow, shell, session, Menu, systemPreferences } = require('electron');
const path = require('path');
const { boot } = require('./bootstrap');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

let win = null;
let runtime = null;
let port = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 560,
    backgroundColor: '#0e0d0c',
    title: 'Phổi Party',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.loadURL(`http://127.0.0.1:${port}/?app=desktop&platform=${process.platform}`);
  win.on('closed', () => { win = null; });
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(async () => {
  // cho phép micro (để "thổi vào micro")
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media' || perm === 'notifications'));
  if (process.platform === 'darwin' && systemPreferences.askForMediaAccess) {
    systemPreferences.askForMediaAccess('microphone').catch(() => {});
  }
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);

  runtime = await boot({
    userDir: app.getPath('userData'),
    shellVersion: app.getVersion(),
    onCoreReady: (p, info) => {
      port = p;
      // Cửa sổ tự tải lại khi lõi mới chạy (giao diện cũng tự reload khi thấy version khác)
      if (info.reloaded && win) win.loadURL(`http://127.0.0.1:${port}/?app=desktop&platform=${process.platform}`);
    },
  });
  createWindow();
  app.on('activate', () => { if (!win) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', async (e) => {
  if (runtime) { e.preventDefault(); const r = runtime; runtime = null; await r.stop().catch(() => {}); app.quit(); }
});
