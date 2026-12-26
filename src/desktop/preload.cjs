'use strict';
const {contextBridge,ipcRenderer} = require('electron');
const api = {};
for (const name of ['load','apply','history','export','preview','restore','folder','window']) {
  api[name] = (...args) => ipcRenderer.invoke('study:'+name,...args);
}
contextBridge.exposeInMainWorld('study',api);
