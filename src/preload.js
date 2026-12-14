const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Store operations
  getStoreValue: (key, defaultValue) => ipcRenderer.invoke('get-store-value', key, defaultValue),
  setStoreValue: (key, value) => ipcRenderer.invoke('set-store-value', key, value),
  
  // Window controls
  toggleAlwaysOnTop: () => ipcRenderer.invoke('toggle-always-on-top'),
  // Mac：输入法组字开始 / 结束，主进程据此临时降低置顶层级，免得候选词被盖住
  setImeComposing: (on) => ipcRenderer.send('ime-composing', !!on),
  minimizeWindow: () => ipcRenderer.invoke('minimize-window'),
  closeWindow: () => ipcRenderer.invoke('close-window'),
  setCompactMode: (isCompact, height) => ipcRenderer.invoke('set-compact-mode', isCompact, height),
  getScreenSize: () => ipcRenderer.invoke('get-screen-size'),
  // 标题栏自己拖动；贴边收起（缩成屏幕右边缘的竖条）
  moveWindow: (x, y, w, h) => ipcRenderer.send('move-window', x, y, w, h),
  toggleDock: () => ipcRenderer.send('toggle-dock'),
  dockMove: (y) => ipcRenderer.send('dock-move', y),
  onDocked: (cb) => ipcRenderer.on('docked', (e, on) => cb(on)),
  
  // 系统通知
  notify: (title, body) => ipcRenderer.invoke('notify', title, body),
  // 全局快捷键 Ctrl+Alt+I：跳到想法页
  onQuickIdea: (cb) => ipcRenderer.on('quick-idea', () => cb()),
  // 全局快捷键 Ctrl+Alt+V：剪贴板文字收进想法
  onClipIdea: (cb) => ipcRenderer.on('clip-idea', (e, text, quiet) => cb(text, quiet)),
  // 收集模式开 / 关（Ctrl+Alt+Shift+V）
  onCollect: (cb) => ipcRenderer.on('collect', (e, on) => cb(on)),

  // 定时提醒：把正弹着的提醒发给右下角小窗（空 = 收起）；小窗里点了 Get / × 回到这里
  showReminders: (items, theme) => ipcRenderer.send('remind-show', items, theme),
  onRemindAct: (cb) => ipcRenderer.on('remind-act', (e, id, got) => cb(id, got)),

  // Platform info
  platform: process.platform
});
