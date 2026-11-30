const { contextBridge, ipcRenderer } = require('electron');

/**
 * Preload script for ArtaStudio Desktop
 * Safely exposes version, platform, and desktop bridge to the renderer process.
 */
contextBridge.exposeInMainWorld('artastudioDesktop', {
  version: '1.0.0',
  platform: process.platform,
  arch: process.arch,
  isElectron: true,
  getAppVersion: () => '1.0.0',
  getPlatform: () => process.platform,
  getArch: () => process.arch,
  ping: () => 'pong',
  openExternal: (url) => {
    if (typeof url === 'string' && (/^https?:\/\//i.test(url))) {
      ipcRenderer.send('desktop:open-external', url);
    }
  },
  // Window Management Controls (AppImage / Electron)
  toggleFullscreen: () => {
    ipcRenderer.send('desktop:window-toggle-fullscreen');
  },
  exitFullscreen: () => {
    ipcRenderer.send('desktop:window-exit-fullscreen');
  },
  restoreNormalWindow: () => {
    ipcRenderer.send('desktop:window-restore-normal');
  },
  minimize: () => {
    ipcRenderer.send('desktop:window-minimize');
  },
  maximize: () => {
    ipcRenderer.send('desktop:window-maximize');
  },
  close: () => {
    ipcRenderer.send('desktop:window-close');
  },
  getWindowState: () => {
    return ipcRenderer.invoke('desktop:window-get-state');
  },
  onFullScreenChange: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, isFs) => callback(isFs);
    ipcRenderer.on('desktop:fullscreen-changed', handler);
    return () => ipcRenderer.removeListener('desktop:fullscreen-changed', handler);
  },
  onMaximizeChange: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, isMax) => callback(isMax);
    ipcRenderer.on('desktop:maximize-changed', handler);
    return () => ipcRenderer.removeListener('desktop:maximize-changed', handler);
  }
});
