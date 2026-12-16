import type { App, BrowserWindow, IpcMain, Session } from 'electron'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { IpcChannels, type AppInfo } from '@shared/ipc'
import { openAppDatabase } from './db/connection'
import { isAllowedUrl } from './network-policy'
import { registerRecipeHandlers } from './recipes/ipc'
import { createRecipeRepository } from './recipes/repository'
import { registerShoppingHandlers } from './shopping/ipc'
import { createShoppingRepository } from './shopping/repository'
import { createSettingsRepository } from './settings/repository'
import { registerSharingHandlers, type FileDeps } from './markdown/ipc'
import { createSharingService } from './markdown/service'
import { SettingsUpdateSchema } from '@shared/settings'
import { loadRenderer, mainWindowOptions } from './window'

export interface MainDeps {
  app: Pick<App, 'whenReady' | 'on' | 'quit' | 'getName' | 'getVersion' | 'setPath' | 'getPath'>
  ipcMain: Pick<IpcMain, 'handle'>
  getSession: () => Pick<Session, 'webRequest' | 'setSpellCheckerEnabled'>
  createWindow: (options: ReturnType<typeof mainWindowOptions>) => BrowserWindow
  getAllWindows: () => unknown[]
  writeClipboard: (text: string) => void
  /** Dialogs and file access for exporting and importing recipes. */
  files: FileDeps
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
  const session = deps.getSession()
  // Chromium downloads spellchecker dictionaries from Google outside of webRequest, so turn it off.
  session.setSpellCheckerEnabled(false)
  session.webRequest.onBeforeRequest((details, callback) => {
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

export const DATABASE_FILE = 'recipebase.db'

const ClipboardTextSchema = z.string().max(100_000)

export async function startApp(deps: MainDeps): Promise<DatabaseSync> {
  if (deps.userDataDir) deps.app.setPath('userData', deps.userDataDir)

  // Turn the spellchecker off as soon as each session exists. On Windows and Linux, Chromium
  // otherwise downloads dictionaries from Google for every language in the list.
  deps.app.on('session-created', (session) => {
    session.setSpellCheckerEnabled(false)
    session.setSpellCheckerLanguages([])
  })

  deps.app.on('window-all-closed', () => {
    if (deps.platform !== 'darwin') deps.app.quit()
  })

  await deps.app.whenReady()

  installNetworkGuard(deps)

  const db = openAppDatabase(join(deps.app.getPath('userData'), DATABASE_FILE))
  deps.app.on('will-quit', () => db.close())

  deps.ipcMain.handle(IpcChannels.getAppInfo, () => getAppInfo(deps))
  const recipes = createRecipeRepository(db)
  registerRecipeHandlers(deps.ipcMain, recipes)
  registerSharingHandlers(deps.ipcMain, createSharingService(db, recipes), deps.files)
  const settings = createSettingsRepository(db)
  deps.ipcMain.handle(IpcChannels.getSettings, () => settings.get())
  deps.ipcMain.handle(IpcChannels.updateSettings, (_event, changes: unknown) =>
    settings.update(SettingsUpdateSchema.parse(changes))
  )
  registerShoppingHandlers(
    deps.ipcMain,
    createShoppingRepository(db, () => settings.get().units)
  )
  deps.ipcMain.handle(IpcChannels.copyText, (_event, text: unknown) =>
    deps.writeClipboard(ClipboardTextSchema.parse(text))
  )
  openMainWindow(deps)

  deps.app.on('activate', () => {
    if (deps.getAllWindows().length === 0) openMainWindow(deps)
  })

  return db
}
