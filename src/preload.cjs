// The window's only door to the main process.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aura', {
  ready: () => ipcRenderer.send('aura:ready'),
  onFrame: (cb) => ipcRenderer.on('aura:frame', (_e, frame) => cb(frame)),
  onNowPlaying: (cb) => ipcRenderer.on('aura:now-playing', (_e, np) => cb(np)),
  control: (action) => ipcRenderer.send('aura:control', action),
  toggleFullscreen: () => ipcRenderer.send('aura:fullscreen'),
  exitFullscreen: () => ipcRenderer.send('aura:exit-fullscreen'),
  settings: () => ipcRenderer.invoke('aura:settings'),
  saveSettings: (values) => ipcRenderer.invoke('aura:save-settings', values),
  quit: () => ipcRenderer.send('aura:quit'),
});
