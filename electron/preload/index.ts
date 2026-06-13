import { contextBridge, ipcRenderer } from 'electron'
import type { SpreadsheetData } from '../../src/types/sheet'

/**
 * レンダラープロセス(React)からメインプロセスの機能を
 * 安全に呼び出すためのAPIをグローバルに公開する。
 *
 * レンダラー側からは window.electronAPI.xxx() で呼び出す。
 */
export interface ElectronAPI {
  auth: {
    restore: () => Promise<{ authenticated: boolean }>
    login: () => Promise<{ success: boolean; error?: string }>
    logout: () => Promise<{ success: boolean }>
    status: () => Promise<{ authenticated: boolean }>
  }
  sheets: {
    get: (spreadsheetId: string) => Promise<SpreadsheetData>
  }
}

const api: ElectronAPI = {
  auth: {
    restore: () => ipcRenderer.invoke('auth:restore'),
    login: () => ipcRenderer.invoke('auth:login'),
    logout: () => ipcRenderer.invoke('auth:logout'),
    status: () => ipcRenderer.invoke('auth:status'),
  },
  sheets: {
    get: (spreadsheetId: string) => ipcRenderer.invoke('sheets:get', spreadsheetId),
  },
}

contextBridge.exposeInMainWorld('electronAPI', api)
