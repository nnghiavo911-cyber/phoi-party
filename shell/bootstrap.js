'use strict';
/*
 * Khởi động lõi + bộ cập nhật. Dùng chung cho app Electron (main.js)
 * và bản chạy không giao diện (headless.js).
 */
const fs = require('fs');
const path = require('path');
const { WebSocket, WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const { Updater } = require('./updater');

function loadConfig(userDir) {
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
  // cấu hình riêng của máy (nhập repo ngay trong app) đè lên bản đóng gói
  if (userDir) { try { Object.assign(cfg, JSON.parse(fs.readFileSync(path.join(userDir, 'config.json'), 'utf8'))); } catch {} }
  if (process.env.PHOI_REPO) cfg.repo = process.env.PHOI_REPO;
  if (process.env.PHOI_VERSION_URL) cfg.versionUrl = process.env.PHOI_VERSION_URL;
  if (process.env.PHOI_ZIP_URL) cfg.zipUrl = process.env.PHOI_ZIP_URL;
  if (process.env.PHOI_UPDATE_MIN) cfg.intervalMin = Number(process.env.PHOI_UPDATE_MIN);
  return cfg;
}

/**
 * @param {object} o
 * @param {string} o.userDir     thư mục dữ liệu riêng của máy
 * @param {string} o.shellVersion
 * @param {number} [o.port]
 * @param {(port:number, info:{reloaded:boolean})=>void} [o.onCoreReady]
 */
async function boot({ userDir, shellVersion, port = Number(process.env.PHOI_PORT) || 47800, onCoreReady, electron = null, onQuit = null, log = console.log }) {
  const cfg = loadConfig(userDir);
  const bundledDir = path.join(__dirname, '..', 'core');
  const updater = new Updater({ config: cfg, bundledDir, userDir, shellVersion, log });
  let core = null;
  let lastState = null;
  const memo = {}; // trạng thái giữ lại qua mỗi lần nạp lại lõi (cửa sổ đang mở…)

  async function loadCore(reloaded = false) {
    const dir = updater.activeDir();
    // xoá cache require của các bản core cũ để nạp lại sạch sẽ
    for (const k of Object.keys(require.cache)) {
      if (k.startsWith(bundledDir + path.sep) || k.startsWith(path.join(userDir, 'core') + path.sep)) delete require.cache[k];
    }
    const Core = require(path.join(dir, 'server.js'));
    core = Core.create({
      deps: { WebSocket, WebSocketServer, QRCode, electron },
      dataDir: userDir,
      coreDir: dir,
      port: core ? core.port : port,
      log,
      host: {
        shellVersion,
        memo,
        quit: () => onQuit && onQuit(),
        get repo() { return /OWNER/.test(cfg.repo || '') ? null : cfg.repo; },
        checkUpdate: (manual) => updater.check(manual),
        setRepo: (repo) => {
          cfg.repo = repo;
          const f = path.join(userDir, 'config.json');
          let local = {}; try { local = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
          local.repo = repo; fs.writeFileSync(f, JSON.stringify(local, null, 2));
          log('[cập nhật] repo =', repo);
          updater.check(true);
        },
      },
    });
    const p = await core.start();
    if (lastState) core.setUpdateState(lastState);
    if (onCoreReady) onCoreReady(p, { reloaded, dir, version: core.version });
    return p;
  }

  updater.on('state', (s) => { lastState = s; if (core) core.setUpdateState(s); });
  updater.on('ready', async () => {
    try {
      log('[cập nhật] nạp lại lõi mới…');
      await core.stop('update');
      await loadCore(true);
    } catch (e) {
      log('[cập nhật] nạp lại thất bại:', e);
    }
  });

  const actualPort = await loadCore(false);
  updater.start();
  return {
    get port() { return core.port; },
    get core() { return core; },
    updater,
    stop: async () => { updater.stop(); await core.stop('quit'); },
  };
}

module.exports = { boot, loadConfig };
