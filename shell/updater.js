'use strict';
/*
 * Tự cập nhật thư mục core/ từ GitHub.
 *  1. Đọc core/version.json trên nhánh main (raw.githubusercontent.com)
 *  2. Nếu mới hơn bản đang chạy -> tải zip của nhánh, bung riêng core/
 *     vào <userData>/core/<version>, rồi báo "ready" để nạp lại nóng.
 *  3. Bản core cần vỏ mới hơn (minShell) -> báo "needShell", không cài.
 */
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const AdmZip = require('adm-zip');

function cmp(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

function readVersion(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'version.json'), 'utf8')); } catch { return null; }
}

class Updater extends EventEmitter {
  constructor({ config, bundledDir, userDir, shellVersion, fetchImpl, log = console.log }) {
    super();
    this.cfg = config;
    this.bundledDir = bundledDir;
    this.root = path.join(userDir, 'core');
    this.shellVersion = shellVersion;
    this.fetch = fetchImpl || globalThis.fetch;
    this.log = log;
    this.busy = false;
    fs.mkdirSync(this.root, { recursive: true });
  }

  get enabled() {
    return !!(this.cfg.repo && !/OWNER/.test(this.cfg.repo)) || !!this.cfg.versionUrl;
  }

  /** Thư mục core đang dùng: bản mới nhất giữa bản đóng gói và bản đã tải. */
  activeDir() {
    let best = { dir: this.bundledDir, v: (readVersion(this.bundledDir) || {}).version || '0.0.0' };
    for (const name of fs.readdirSync(this.root)) {
      const dir = path.join(this.root, name);
      const meta = readVersion(dir);
      if (!meta || !fs.existsSync(path.join(dir, 'server.js'))) continue;
      if (meta.minShell && cmp(meta.minShell, this.shellVersion) > 0) continue;
      if (cmp(meta.version, best.v) > 0) best = { dir, v: meta.version };
    }
    return best.dir;
  }

  urls() {
    const { repo, branch = 'main' } = this.cfg;
    return {
      version: this.cfg.versionUrl || `https://raw.githubusercontent.com/${repo}/${branch}/core/version.json`,
      zip: this.cfg.zipUrl || `https://codeload.github.com/${repo}/zip/refs/heads/${branch}`,
    };
  }

  start(intervalMin = this.cfg.intervalMin || 5) {
    if (!this.enabled) this.log('[cập nhật] chưa cấu hình repo GitHub — chờ nhập trong app');
    setTimeout(() => this.check(), 4000);
    this.timer = setInterval(() => this.check(), intervalMin * 60 * 1000);
  }

  stop() { clearInterval(this.timer); }

  async check(manual = false) {
    if (!this.enabled) { if (manual) this.emit('state', { state: 'off' }); return; }
    if (this.busy) return;
    this.busy = true;
    try {
      const current = (readVersion(this.activeDir()) || {}).version || '0.0.0';
      if (manual) this.emit('state', { state: 'checking', current });
      const u = this.urls();
      const res = await this.fetch(`${u.version}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status} khi đọc version.json`);
      const remote = await res.json();
      if (cmp(remote.version, current) <= 0) {
        if (manual) this.emit('state', { state: 'latest', current });
        return;
      }
      if (remote.minShell && cmp(remote.minShell, this.shellVersion) > 0) {
        this.emit('state', { state: 'needShell', version: remote.version, minShell: remote.minShell, current });
        return;
      }
      this.emit('state', { state: 'downloading', version: remote.version, current });
      this.log(`[cập nhật] tải core ${remote.version}…`);
      const zipRes = await this.fetch(u.zip);
      if (!zipRes.ok) throw new Error(`HTTP ${zipRes.status} khi tải zip`);
      const buf = Buffer.from(await zipRes.arrayBuffer());
      const dir = this.install(buf, remote.version);
      this.log(`[cập nhật] đã cài core ${remote.version} vào ${dir}`);
      this.cleanup(dir);
      this.emit('state', { state: 'ready', version: remote.version, notes: remote.notes || '' });
      this.emit('ready', dir);
    } catch (e) {
      this.log('[cập nhật] lỗi:', e.message);
      if (manual) this.emit('state', { state: 'error', message: e.message });
    } finally {
      this.busy = false;
    }
  }

  install(buf, version) {
    const zip = new AdmZip(buf);
    const staging = path.join(this.root, `.staging-${Date.now()}`);
    fs.mkdirSync(staging, { recursive: true });
    let count = 0;
    for (const entry of zip.getEntries()) {
      // repo-main/core/xxx  ->  xxx
      const m = entry.entryName.match(/^[^/]+\/core\/(.+)$/);
      if (!m || entry.isDirectory) continue;
      const rel = path.normalize(m[1]);
      if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
      const out = path.join(staging, rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, entry.getData());
      count++;
    }
    const meta = readVersion(staging);
    if (!count || !meta || !fs.existsSync(path.join(staging, 'server.js'))) {
      fs.rmSync(staging, { recursive: true, force: true });
      throw new Error('Gói tải về không có core/ hợp lệ');
    }
    const final = path.join(this.root, meta.version || version);
    fs.rmSync(final, { recursive: true, force: true });
    fs.renameSync(staging, final);
    return final;
  }

  /** Giữ lại bản đang dùng + 1 bản trước để lùi lại nếu cần. */
  cleanup(keepDir) {
    const dirs = fs.readdirSync(this.root)
      .map((n) => path.join(this.root, n))
      .filter((d) => d !== keepDir && readVersion(d))
      .sort((a, b) => cmp(readVersion(b).version, readVersion(a).version));
    for (const d of dirs.slice(1)) fs.rmSync(d, { recursive: true, force: true });
    for (const n of fs.readdirSync(this.root)) if (n.startsWith('.staging-')) fs.rmSync(path.join(this.root, n), { recursive: true, force: true });
  }
}

module.exports = { Updater, cmp };
