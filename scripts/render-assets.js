// Vẽ icon (menu bar, khay, app) bằng chính bộ vẽ của vật phẩm.
//   npx electron scripts/render-assets.js
const { app, BrowserWindow } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };
app.whenReady().then(async () => {
  const srv = http.createServer((req, res) => {
    const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
  }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL(`http://127.0.0.1:${srv.address().port}/scripts/assets.html`);
  let out = null;
  for (let i = 0; i < 50 && !out; i++) { out = await win.webContents.executeJavaScript('window.__out || null'); if (!out) await new Promise((r) => setTimeout(r, 100)); }
  for (const [name, url] of Object.entries(out)) {
    const dest = name === 'icon.png' ? path.join(root, 'build', name) : path.join(root, 'core', 'assets', name);
    fs.writeFileSync(dest, Buffer.from(url.split(',')[1], 'base64'));
    console.log('✓', path.relative(root, dest));
  }
  srv.close(); app.quit();
});
