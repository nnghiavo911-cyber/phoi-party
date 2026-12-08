#!/usr/bin/env node
'use strict';
/*
 * Chạy Phổi Party không cần cửa sổ (máy chủ phụ, Raspberry Pi, Linux…).
 * Các máy khác/điện thoại mở trình duyệt tới địa chỉ in ra bên dưới.
 *   node shell/headless.js
 * Biến môi trường: PHOI_PORT, PHOI_DATA, PHOI_REPO
 */
const os = require('os');
const path = require('path');
const { boot } = require('./bootstrap');
const pkg = require('../package.json');

const userDir = process.env.PHOI_DATA || path.join(os.homedir(), '.phoi-party');

boot({ userDir, shellVersion: pkg.version }).then((rt) => {
  const stop = async () => { await rt.stop(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}).catch((e) => { console.error(e); process.exit(1); });
