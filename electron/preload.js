const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vinewoodDesktop', {
  isDesktop: true,
  platform: process.platform,
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  getVersion: () => ipcRenderer.invoke('get-app-version')
});
