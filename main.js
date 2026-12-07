// Lumen desktop app: main process.
// Serves the interface from a private local web server (YouTube embeds refuse file:// pages),
// opens outside links in the default browser, and saves downloads to ~/Downloads/Lumen.
const { app, BrowserWindow, WebContentsView, shell, ipcMain, session, Menu, components } = require('electron');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');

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
    // A fixed port keeps the page's address the same between launches; fall back to any free port
    const done = () => resolve(`http://127.0.0.1:${server.address().port}`);
    server.once('error', () => server.listen(0, '127.0.0.1', done));
    server.listen(47321, '127.0.0.1', done);
  });
}

/* ---------- saved settings ----------
   Keys, accounts, watchlist and progress live in a file in the app's data folder,
   so they survive restarts and updates. */
const DATA_FILE = () => path.join(app.getPath('userData'), 'lumen-data.json');
let dataCache = null, saveTimer = null;
function loadData() {
  if (!dataCache) { try { dataCache = JSON.parse(fs.readFileSync(DATA_FILE(), 'utf8')); } catch { dataCache = {}; } }
  return dataCache;
}
function saveData(key, value) {
  const d = loadData();
  if (value === null || value === undefined) delete d[key]; else d[key] = value;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { fs.writeFileSync(DATA_FILE(), JSON.stringify(d)); } catch (e) { console.warn('Could not save settings', e); } }, 300);
}
app.on('before-quit', () => { if (dataCache) { clearTimeout(saveTimer); try { fs.writeFileSync(DATA_FILE(), JSON.stringify(dataCache)); } catch {} } });

function isHttps(u) { try { return new URL(u).protocol === 'https:'; } catch { return false; } }


/* ---------- in-app updates from GitHub Releases ----------
   Checks the latest release, downloads the file for this computer, swaps it in and restarts.
   Mac: replaces Lumen.app with the new one from the release's -mac.zip.
   Windows: runs the new installer silently. Linux: replaces the AppImage. */
const REPO = 'denialkcm26-sketch/lumen';
let latest = null;
let installing = false;
const parts = (v) => String(v).replace(/^v/, '').split(/[.-]/).slice(0, 3).map((n) => parseInt(n, 10) || 0);
const isNewer = (a, b) => { const x = parts(a), y = parts(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const shq = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
const sendUpdate = (d) => win && !win.isDestroyed() && win.webContents.send('update', d);

function pickAsset(assets) {
  if (process.platform === 'darwin') return assets.find((a) => /-mac\.zip$/i.test(a.name) && (process.arch === 'arm64') === /arm64/i.test(a.name));
  if (process.platform === 'win32') return assets.find((a) => /setup.*\.exe$/i.test(a.name));
  return assets.find((a) => /\.AppImage$/i.test(a.name));
}

async function checkUpdate() {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Lumen' } });
  if (!r.ok) throw new Error('GitHub answered ' + r.status);
  const j = await r.json();
  const v = String(j.tag_name || '').replace(/^v/, '');
  const asset = /^\d+\.\d+\.\d+/.test(v) ? pickAsset(j.assets || []) : null;
  latest = asset ? { version: v, asset, page: j.html_url } : null;
  return { current: app.getVersion(), latest: v, available: !!asset && isNewer(v, app.getVersion()), page: j.html_url, notes: j.body || '' };
}

async function download(url, dest) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Lumen' } });
  if (!r.ok || !r.body) throw new Error('Download failed (' + r.status + ')');
  const total = +r.headers.get('content-length') || 0;
  const out = fs.createWriteStream(dest);
  const reader = r.body.getReader();
  let got = 0, last = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (!out.write(Buffer.from(value))) await new Promise((res) => out.once('drain', res));
    if (Date.now() - last > 250) { last = Date.now(); sendUpdate({ state: 'downloading', received: got, total }); }
  }
  await new Promise((res, rej) => out.end((e) => (e ? rej(e) : res())));
  if (total && got !== total) throw new Error('Download was cut short. Try again.');
}

async function installUpdate() {
  if (installing) return;
  installing = true;
  try {
    if (!latest) await checkUpdate();
    if (!latest || !isNewer(latest.version, app.getVersion())) throw new Error('Lumen is already up to date.');
    if (process.platform === 'darwin') {
      const bundle = path.resolve(app.getPath('exe'), '..', '..', '..');
      if (!bundle.endsWith('.app') || bundle.startsWith('/Volumes/') || bundle.includes('AppTranslocation')) throw new Error('Drag Lumen into your Applications folder, open it from there, then update.');
      fs.accessSync(path.dirname(bundle), fs.constants.W_OK);
    }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-update-'));
    const file = path.join(dir, latest.asset.name);
    sendUpdate({ state: 'downloading', received: 0, total: latest.asset.size || 0 });
    await download(latest.asset.browser_download_url, file);
    sendUpdate({ state: 'installing', version: latest.version });

    if (process.platform === 'darwin') {
      const bundle = path.resolve(app.getPath('exe'), '..', '..', '..');
      await new Promise((res, rej) => execFile('/usr/bin/ditto', ['-x', '-k', file, dir], (e) => (e ? rej(new Error('Could not unpack the update.')) : res())));
      const fresh = fs.readdirSync(dir).find((n) => n.endsWith('.app'));
      if (!fresh) throw new Error('The update package had no app inside.');
      const script = path.join(dir, 'swap.sh');
      fs.writeFileSync(script, [
        '#!/bin/bash',
        `while kill -0 ${process.pid} 2>/dev/null; do sleep 0.3; done`,
        `OLD=${shq(bundle)}`,
        `NEW=${shq(path.join(dir, fresh))}`,
        'rm -rf "$OLD.previous"',
        'if mv "$OLD" "$OLD.previous"; then',
        '  if mv "$NEW" "$OLD"; then rm -rf "$OLD.previous"; else mv "$OLD.previous" "$OLD"; fi',
        'fi',
        'xattr -cr "$OLD" 2>/dev/null',
        'open "$OLD"',
        ''
      ].join('\n'), { mode: 0o755 });
      spawn('/bin/bash', [script], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'win32') {
      spawn(file, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
    } else {
      const target = process.env.APPIMAGE;
      if (!target) throw new Error('Updates work when Lumen runs from its AppImage.');
      fs.copyFileSync(file, target + '.new');
      fs.chmodSync(target + '.new', 0o755);
      fs.renameSync(target + '.new', target);
      spawn(target, [], { detached: true, stdio: 'ignore' }).unref();
    }
    sendUpdate({ state: 'restarting', version: latest.version });
    setTimeout(() => app.quit(), 600);
  } catch (e) {
    installing = false;
    const msg = e.code === 'EACCES' || e.code === 'EPERM' ? 'Lumen can’t write to its folder. Move it into Applications and try again.' : e.message;
    sendUpdate({ state: 'error', error: msg, page: latest && latest.page });
  }
}

function autoCheck() {
  if (!app.isPackaged) return;
  checkUpdate().then((u) => { if (u.available) sendUpdate({ state: 'available', version: u.latest, current: u.current }); }).catch(() => {});
}


/* ---------- streaming services in a Lumen window ----------
   Opens the service's own website (Netflix, HBO Max, Pluto TV...) in its own window with a saved session,
   so you sign in once on their page. Lumen never sees the password. */
const svcWindows = new Map();
function openService(url) {
  const host = new URL(url).hostname;
  const existing = svcWindows.get(host);
  if (existing && !existing.isDestroyed()) { existing.loadURL(url); existing.show(); existing.focus(); return; }
  const w = new BrowserWindow({
    width: 1280, height: 800, minWidth: 480, minHeight: 360, backgroundColor: '#000', autoHideMenuBar: true, title: 'Lumen',
    // YouTube signs in to Lumen's own session, so a YouTube Premium account also removes ads from videos played in Lumen
    webPreferences: { partition: /(^|\.)(youtube|google)\.com$/.test(host) ? undefined : 'persist:services', contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  svcWindows.set(host, w);
  // Streaming sites check the browser: present Lumen's service windows as the Chrome they are built on
  w.webContents.setUserAgent(w.webContents.getUserAgent().replace(/\s(Electron|Lumen)\/\S+/gi, ''));
  w.on('closed', () => svcWindows.delete(host));
  // Links that would open a new window stay in this one
  w.webContents.setWindowOpenHandler(({ url: u }) => { if (isHttps(u)) w.loadURL(u); return { action: 'deny' }; });
  w.webContents.on('context-menu', () => {
    Menu.buildFromTemplate([
      { label: 'Back', enabled: w.webContents.navigationHistory.canGoBack(), click: () => w.webContents.navigationHistory.goBack() },
      { label: 'Forward', enabled: w.webContents.navigationHistory.canGoForward(), click: () => w.webContents.navigationHistory.goForward() },
      { label: 'Reload', click: () => w.webContents.reload() },
      { type: 'separator' },
      { label: 'Open in browser', click: () => shell.openExternal(w.webContents.getURL()) }
    ]).popup({ window: w });
  });
  w.webContents.on('before-input-event', (e, input) => {
    if ((input.meta || input.control) && input.key === '[' && w.webContents.navigationHistory.canGoBack()) { w.webContents.navigationHistory.goBack(); e.preventDefault(); }
  });
  w.loadURL(url);
}

/* ---------- streaming services inside the Lumen window ----------
   Netflix, HBO Max, Disney+ and the others load in a view inside Lumen's own window, under Lumen's top bar.
   You sign in on the service's own page; Lumen never sees the password. */
let svcView = null, svcBounds = null, svcFull = false, svcTheater = false;
// Player pages of the services: when one opens, the film fills the whole Lumen window
const PLAYER_URL = /netflix\.com\/watch\/|hbomax\.com\/video\/|max\.com\/video\/|primevideo\.com\/.*(play|watch)|amazon\.[a-z.]+\/gp\/video\/.*(play|watch)|disneyplus\.com\/(play|video)\/|tv\.apple\.com\/.*(play|episode)|pluto\.tv\/.*\/(live-tv|on-demand\/movies\/[^/]+\/details\/?$)|tubitv\.com\/movies\/|watch\.plex\.tv\/.*\/watch|youtube\.com\/watch|skyshowtime\.com\/watch\//i;
const svcPartition = (url) => (/(^|\.)(youtube|google)\.com$/.test(new URL(url).hostname) ? undefined : 'persist:services');
function svcSend(extra = {}) {
  if (!win || win.isDestroyed() || !svcView) return;
  const wc = svcView.webContents;
  win.webContents.send('svc', { url: wc.getURL(), title: wc.getTitle(), canBack: wc.navigationHistory.canGoBack(), canFwd: wc.navigationHistory.canGoForward(), loading: wc.isLoading(), ...extra });
}
function svcFit() {
  if (!svcView || !win) return;
  if (svcFull || svcTheater) { const [w, h] = win.getContentSize(); svcView.setBounds({ x: 0, y: 0, width: w, height: h }); }
  else if (svcBounds) svcView.setBounds(svcBounds);
}
function svcClose() {
  if (!svcView) return;
  if (svcFull && win.isFullScreen()) win.setFullScreen(false);
  svcFull = false; svcTheater = false;
  try { win.contentView.removeChildView(svcView); } catch {}
  svcView.webContents.close();
  svcView = null;
  win.webContents.send('svc', { closed: true });
}
function svcOpen(url, bounds) {
  svcBounds = bounds || svcBounds;
  const part = svcPartition(url);
  if (svcView && svcView.partition !== part) svcClose();
  if (!svcView) {
    svcView = new WebContentsView({ webPreferences: { partition: part, contextIsolation: true, sandbox: true, nodeIntegration: false } });
    svcView.partition = part;
    svcView.setBackgroundColor('#000000');
    const wc = svcView.webContents;
    // Streaming sites check the browser: present the view as the Chrome it is built on
    wc.setUserAgent(wc.getUserAgent().replace(/\s(Electron|Lumen)\/\S+/gi, ''));
    wc.setWindowOpenHandler(({ url: u }) => { if (isHttps(u)) wc.loadURL(u); return { action: 'deny' }; });
    ['did-start-loading', 'did-stop-loading', 'did-navigate', 'did-navigate-in-page', 'page-title-updated'].forEach((ev) => wc.on(ev, () => svcSend()));
    const theater = (_e, u) => { const t = PLAYER_URL.test(u); if (t !== svcTheater) { svcTheater = t; svcFit(); svcSend({ theater: t }); } };
    wc.on('did-navigate', theater); wc.on('did-navigate-in-page', theater);
    // Esc leaves the film (back to the service page), and from there closes back to Lumen
    wc.on('before-input-event', (e, i) => {
      if (i.type !== 'keyDown' || i.key !== 'Escape' || svcFull) return;
      if (svcTheater) { svcTheater = false; svcFit(); svcSend({ theater: false }); } else svcClose();
    });
    wc.on('enter-html-full-screen', () => { svcFull = true; win.setFullScreen(true); svcFit(); svcSend({ full: true }); });
    wc.on('leave-html-full-screen', () => { svcFull = false; win.setFullScreen(false); svcFit(); svcSend({ full: false }); });
    wc.on('context-menu', () => Menu.buildFromTemplate([
      { label: 'Back', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
      { label: 'Forward', enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
      { label: 'Reload', click: () => wc.reload() },
      { type: 'separator' },
      { label: 'Open in browser', click: () => shell.openExternal(wc.getURL()) }
    ]).popup({ window: win }));
    win.contentView.addChildView(svcView);
  }
  svcFit();
  svcView.webContents.loadURL(url);
}

async function createWindow() {
  origin = origin || await startServer();
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 380, minHeight: 560,
    backgroundColor: '#1c1714', autoHideMenuBar: true, title: 'Lumen',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (isHttps(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(origin)) { e.preventDefault(); if (isHttps(url)) shell.openExternal(url); } });
  win.webContents.once('did-finish-load', () => setTimeout(autoCheck, 4000));
  win.loadURL(origin + '/');
}

app.whenReady().then(async () => {
  // castLabs Electron: wait until the Widevine DRM module is installed (downloaded from Google on first run)
  if (components && components.whenReady) {
    try { await components.whenReady(); console.log('Widevine ready', components.status()); } catch (e) { console.warn('Widevine not available:', e); }
  }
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
  ipcMain.handle('open-service', (_e, url) => { if (isHttps(url)) openService(url); });
  ipcMain.on('svc-open', (_e, url, b) => { if (isHttps(url)) svcOpen(url, b); });
  ipcMain.on('svc-bounds', (_e, b) => { if (b && b.width > 0) { svcBounds = { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; svcFit(); } });
  ipcMain.on('svc-nav', (_e, cmd) => {
    if (!svcView) return;
    const wc = svcView.webContents;
    if (cmd === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    else if (cmd === 'forward' && wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
    else if (cmd === 'reload') wc.reload();
    else if (cmd === 'external') shell.openExternal(wc.getURL());
    else if (cmd === 'close') svcClose();
  });
  ipcMain.handle('download', (_e, url) => {
    try { const u = new URL(url); if (u.protocol === 'https:' && DL_HOSTS.test(u.hostname)) { win.webContents.downloadURL(url); return true; } } catch {}
    return false;
  });
  ipcMain.handle('show-file', (_e, p) => {
    const dir = path.join(app.getPath('downloads'), 'Lumen');
    if (typeof p === 'string' && path.normalize(p).startsWith(dir)) shell.showItemInFolder(p);
  });

  ipcMain.handle('app-version', () => app.getVersion());
  ipcMain.handle('data-load', () => loadData());
  ipcMain.on('data-save', (_e, key, value) => { if (typeof key === 'string' && key.length < 40) saveData(key, value); });
  ipcMain.handle('update-check', () => checkUpdate());
  ipcMain.handle('update-install', () => { installUpdate(); return true; });
  setInterval(autoCheck, 6 * 60 * 60 * 1000);

  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
