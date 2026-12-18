'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktopFiles', Object.freeze({
  open: () => ipcRenderer.invoke('document:open'),
  save: (text, saveAs = false) => ipcRenderer.invoke('document:save', text, saveAs),
  setDirty: value => ipcRenderer.send('document:dirty', value === true),
  onMenuAction: callback => ipcRenderer.on('menu:action', (_event, action) => { if (['open', 'save', 'save-as'].includes(action)) callback(action); }),
}));
