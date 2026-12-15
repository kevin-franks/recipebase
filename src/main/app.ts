import type { App, BrowserWindow, IpcMain, Session } from 'electron'
import { join } from 'node:path'
import { IpcChannels, type AppInfo } from '@shared/ipc'
import { isAllowedUrl } from './network-policy'
import { loadRenderer, mainWindowOptions } from './window'

export interface MainDeps {
  app: Pick<App, 'whenReady' | 'on' | 'quit' | 'getName' | 'getVersion' | 'setPath'>
  ipcMain: Pick<IpcMain, 'handle'>
  getSession: () => Pick<Session, 'webRequest'>
  createWindow: (options: ReturnType<typeof mainWindowOptions>) => BrowserWindow
  getAllWindows: () => unknown[]
  platform: NodeJS.Platform
  baseDir: string
  devServerUrl?: string
  /** Overrides where app data is stored; tests use this to start from a clean profile. */
  userDataDir?: string
}

export function getAppInfo(deps: Pick<MainDeps, 'app' | 'platform'>): AppInfo {
  return { name: deps.app.getName(), version: deps.app.getVersion(), platform: deps.platform }
}

/** Cancels every request that would leave the computer. */
export function installNetworkGuard(deps: Pick<MainDeps, 'getSession' | 'devServerUrl'>): void {
  deps.getSession().webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !isAllowedUrl(details.url, deps.devServerUrl) })
  })
}

export function openMainWindow(deps: MainDeps): BrowserWindow {
  const window = deps.createWindow(mainWindowOptions(join(deps.baseDir, '../preload/index.js')))
  window.once('ready-to-show', () => window.show())
  // Links to outside sites never open inside the app.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  void loadRenderer(window, join(deps.baseDir, '../renderer'), deps.devServerUrl)
  return window
}

export async function startApp(deps: MainDeps): Promise<void> {
  if (deps.userDataDir) deps.app.setPath('userData', deps.userDataDir)

  deps.app.on('window-all-closed', () => {
    if (deps.platform !== 'darwin') deps.app.quit()
  })

  await deps.app.whenReady()

  installNetworkGuard(deps)
  deps.ipcMain.handle(IpcChannels.getAppInfo, () => getAppInfo(deps))
  openMainWindow(deps)

  deps.app.on('activate', () => {
    if (deps.getAllWindows().length === 0) openMainWindow(deps)
  })
}
