const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('fuel', {
  load: () => ipcRenderer.invoke('data:load'),
  save: (text) => ipcRenderer.invoke('data:save', text),
  saveSync: (text) => ipcRenderer.sendSync('data:saveSync', text),
  exportFile: (text, name, ext) => ipcRenderer.invoke('data:export', { text, name, ext }),
  importFile: () => ipcRenderer.invoke('data:import'),
  openFolder: () => ipcRenderer.invoke('data:openFolder'),
  info: () => ipcRenderer.invoke('app:info'),
  setShellPrefs: (p) => ipcRenderer.invoke('shell:prefs', p),
  pickFolder: (suggested) => ipcRenderer.invoke('shell:pickFolder', suggested),
  backupNow: () => ipcRenderer.invoke('shell:backupNow'),
  testNotification: (body) => ipcRenderer.invoke('shell:testNotification', body),
  addPhotos: () => ipcRenderer.invoke('photos:add'),
  deletePhoto: (file) => ipcRenderer.invoke('photos:delete', file),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateProgress: (cb) => { const h = (_e, p) => cb(p); ipcRenderer.on('update:progress', h); return () => ipcRenderer.removeListener('update:progress', h); },
  onNav: (cb) => { const h = (_e, s) => cb(s); ipcRenderer.on('nav', h); return () => ipcRenderer.removeListener('nav', h); },
  onWater: (cb) => { const h = (_e, ml) => cb(ml); ipcRenderer.on('water', h); return () => ipcRenderer.removeListener('water', h); }
});
