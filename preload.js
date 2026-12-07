const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lumen', {
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  openService: (url) => ipcRenderer.invoke('open-service', url),
  svcOpen: (url, bounds) => ipcRenderer.send('svc-open', url, bounds),
  svcBounds: (bounds) => ipcRenderer.send('svc-bounds', bounds),
  svcNav: (cmd) => ipcRenderer.send('svc-nav', cmd),
  onSvc: (cb) => ipcRenderer.on('svc', (_e, d) => cb(d)),
  download: (url) => ipcRenderer.invoke('download', url),
  showFile: (p) => ipcRenderer.invoke('show-file', p),
  onDownload: (cb) => ipcRenderer.on('dl', (_e, d) => cb(d)),
  platform: process.platform,
  appVersion: () => ipcRenderer.invoke('app-version'),
  loadData: () => ipcRenderer.invoke('data-load'),
  saveData: (key, value) => ipcRenderer.send('data-save', key, value),
  checkUpdate: () => ipcRenderer.invoke('update-check'),
  installUpdate: () => ipcRenderer.invoke('update-install'),
  onUpdate: (cb) => ipcRenderer.on('update', (_e, d) => cb(d))
});
