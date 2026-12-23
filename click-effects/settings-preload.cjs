'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('colorSettings', {
  get: () => ipcRenderer.invoke('settings:get-color'),
  set: color => ipcRenderer.invoke('settings:set-color', color),
  getMode: () => ipcRenderer.invoke('settings:get-mode'),
  setMode: mode => ipcRenderer.invoke('settings:set-mode', mode),
});
