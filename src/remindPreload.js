// 定时提醒小窗（renderer/remind.html）专用：只能收提醒列表、回报点了哪个
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('remindAPI', {
  onItems: (cb) => ipcRenderer.on('remind-items', (e, items, theme) => cb(items, theme)),
  act: (id, got) => ipcRenderer.send('remind-act', id, !!got)
});
