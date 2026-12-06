// Lumen desktop app: main process.
// Serves the interface from a private local web server (YouTube embeds refuse file:// pages),
// opens outside links in the default browser, and saves downloads to ~/Downloads/Lumen.
const { app, BrowserWindow, shell, ipcMain, session } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, 'renderer');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const DL_HOSTS = /(^|\.)archive\.org$/i;
let win;
let origin;

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const file = path.normalize(path.join(ROOT, rel));
      if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end('Not found'); }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`));
  });
}

function isHttps(u) { try { return new URL(u).protocol === 'https:'; } catch { return false; } }

async function createWindow() {
  origin = origin || await startServer();
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 380, minHeight: 560,
    backgroundColor: '#1c1714', autoHideMenuBar: true, title: 'Lumen',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (isHttps(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(origin)) { e.preventDefault(); if (isHttps(url)) shell.openExternal(url); } });
  win.loadURL(origin + '/');
}

app.whenReady().then(() => {
  session.defaultSession.on('will-download', (_e, item) => {
    const dir = path.join(app.getPath('downloads'), 'Lumen');
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, item.getFilename());
    item.setSavePath(target);
    const id = item.getURL();
    const send = (state) => win && !win.isDestroyed() && win.webContents.send('dl', { id, name: item.getFilename(), state, received: item.getReceivedBytes(), total: item.getTotalBytes(), path: target });
    send('progressing');
    item.on('updated', (_ev, state) => send(state === 'interrupted' ? 'interrupted' : 'progressing'));
    item.once('done', (_ev, state) => send(state));
  });

  ipcMain.handle('open-external', (_e, url) => { if (isHttps(url)) return shell.openExternal(url); });
  ipcMain.handle('download', (_e, url) => {
    try { const u = new URL(url); if (u.protocol === 'https:' && DL_HOSTS.test(u.hostname)) { win.webContents.downloadURL(url); return true; } } catch {}
    return false;
  });
  ipcMain.handle('show-file', (_e, p) => {
    const dir = path.join(app.getPath('downloads'), 'Lumen');
    if (typeof p === 'string' && path.normalize(p).startsWith(dir)) shell.showItemInFolder(p);
  });

  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
