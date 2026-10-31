import { contextBridge, ipcRenderer } from 'electron'
import type { DesktopApi } from '../shared/ipc'

const api: DesktopApi = {
  signIn: () => ipcRenderer.invoke('auth:signIn'),
  signOut: () => ipcRenderer.invoke('auth:signOut'),
  convexToken: (forceRefresh) => ipcRenderer.invoke('auth:convexToken', forceRefresh),
  hasSession: () => ipcRenderer.invoke('auth:hasSession'),
  user: () => ipcRenderer.invoke('auth:user'),
  notify: (alert) => ipcRenderer.send('notify', alert),
  setTray: (tray) => ipcRenderer.send('tray', tray),
  onCommand: (listener) => {
    const handler = (_: unknown, command: string) => listener(command)
    ipcRenderer.on('command', handler)
    return () => ipcRenderer.removeListener('command', handler)
  },
}

contextBridge.exposeInMainWorld('desktop', api)
