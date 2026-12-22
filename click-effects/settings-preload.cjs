'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('colorSettings', {
  get: () => ipcRenderer.invoke('settings:get-color'),
  set: color => ipcRenderer.invoke('settings:set-color', color),
});
