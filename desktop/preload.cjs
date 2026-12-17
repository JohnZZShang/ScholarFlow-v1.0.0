'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('scholarflow', {
  desktop: true,
  platform: process.platform,
  selectFolder: (options) => ipcRenderer.invoke('sf:select-folder', options || {}),
  selectFile: (options) => ipcRenderer.invoke('sf:select-file', options || {}),
  openPath: (target) => ipcRenderer.invoke('sf:open-path', target),
  info: () => ipcRenderer.invoke('sf:info'),
  uninstall: () => ipcRenderer.invoke('sf:uninstall'),
});
