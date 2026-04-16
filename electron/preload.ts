import { contextBridge, ipcRenderer } from 'electron';

/**
 * Preload script.
 *
 * Exposes a minimal, typed API to the renderer via `contextBridge`.
 * Keeping surface area small guards against arbitrary IPC abuse while
 * still giving the game access to essential window controls.
 */
export interface NavalWarfareBridge {
  minimize(): Promise<void>;
  toggleMaximize(): Promise<void>;
  quit(): Promise<void>;
  getVersion(): Promise<string>;
  platform: NodeJS.Platform;
}

const api: NavalWarfareBridge = {
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:maximize'),
  quit: () => ipcRenderer.invoke('window:close'),
  getVersion: () => ipcRenderer.invoke('app:getVersion'),
  platform: process.platform,
};

contextBridge.exposeInMainWorld('naval', api);
