const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lumen', {
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  download: (url) => ipcRenderer.invoke('download', url),
  showFile: (p) => ipcRenderer.invoke('show-file', p),
  onDownload: (cb) => ipcRenderer.on('dl', (_e, d) => cb(d)),
  platform: process.platform
});
