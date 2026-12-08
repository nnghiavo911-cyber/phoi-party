#!/usr/bin/env node
// Tạo cặp khoá ký bản cập nhật (Ed25519). Chạy 1 lần.
//   node scripts/keygen.js
// Khoá riêng: ~/.phoi-party/signing-key.pem (GIỮ KỸ, sao lưu; KHÔNG đưa lên GitHub)
// Khoá công khai: ghi vào shell/config.json -> đóng gói vào app để kiểm chữ ký.
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const keyFile = process.env.PHOI_SIGNING_KEY || path.join(os.homedir(), '.phoi-party', 'signing-key.pem');
if (fs.existsSync(keyFile)) { console.log('Đã có khoá ở', keyFile); process.exit(0); }
const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
fs.mkdirSync(path.dirname(keyFile), { recursive: true });
fs.writeFileSync(keyFile, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
const cfgFile = path.join(__dirname, '..', 'shell', 'config.json');
const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
cfg.publicKey = publicKey.export({ type: 'spki', format: 'pem' });
fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2) + '\n');
console.log('✓ Khoá riêng:', keyFile, '\n✓ Khoá công khai đã ghi vào shell/config.json');
