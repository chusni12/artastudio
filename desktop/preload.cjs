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
  }
});
