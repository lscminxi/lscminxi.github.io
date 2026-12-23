'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('clickOverlay', {
  ready() { ipcRenderer.send('effect:ready'); },
  onPointer(callback) {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('effect:pointer', (_event, pointer) => callback(pointer));
  },
  onColor(callback) {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('effect:color', (_event, color) => callback(color));
  },
  onColorMode(callback) {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('effect:color-mode', (_event, mode) => callback(mode));
  },
  onPause(callback) {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('effect:pause', (_event, paused) => callback(paused));
  },
});
