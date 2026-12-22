'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('clickOverlay', {
  ready() { ipcRenderer.send('effect:ready'); },
  onPointer(callback) {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('effect:pointer', (_event, pointer) => callback(pointer));
  },
  onPause(callback) {
    if (typeof callback !== 'function') return;
    ipcRenderer.on('effect:pause', (_event, paused) => callback(paused));
  },
});
