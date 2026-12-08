#!/usr/bin/env node
// Ký thư mục core/: core/manifest.json (sha256 từng file) + core/manifest.sig (Ed25519).
// App chỉ cài bản core tải về khi chữ ký và mọi mã băm khớp.
//   node scripts/sign-core.js
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const core = path.join(__dirname, '..', 'core');
const keyFile = process.env.PHOI_SIGNING_KEY || path.join(os.homedir(), '.phoi-party', 'signing-key.pem');
if (!fs.existsSync(keyFile)) { console.error('Chưa có khoá ký. Chạy: node scripts/keygen.js'); process.exit(1); }
const files = {};
(function walk(dir) {
  for (const n of fs.readdirSync(dir).sort()) {
    if (n === '.DS_Store') continue;
    const f = path.join(dir, n);
    if (fs.statSync(f).isDirectory()) { walk(f); continue; }
    const rel = path.relative(core, f).split(path.sep).join('/');
    if (rel === 'manifest.json' || rel === 'manifest.sig') continue;
    files[rel] = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  }
})(core);
const version = JSON.parse(fs.readFileSync(path.join(core, 'version.json'), 'utf8')).version;
const manifest = Buffer.from(JSON.stringify({ version, files }, null, 1) + '\n');
const sig = crypto.sign(null, manifest, fs.readFileSync(keyFile));
fs.writeFileSync(path.join(core, 'manifest.json'), manifest);
fs.writeFileSync(path.join(core, 'manifest.sig'), sig.toString('base64') + '\n');
console.log(`✓ Đã ký core ${version} (${Object.keys(files).length} file)`);
