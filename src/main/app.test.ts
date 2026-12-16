import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { tempDir } from './test-utils'
import type { BrowserWindow } from 'electron'
import { IpcChannels } from '@shared/ipc'
import {
  DATABASE_FILE,
  getAppInfo,
  installNetworkGuard,
  openMainWindow,
  startApp,
  type MainDeps
} from './app'

function makeWindow() {
  const handlers: Record<string, () => void> = {}
  let openHandler: (() => unknown) | undefined
  return {
    handlers,
    get openHandler() {
      return openHandler
    },
    once: vi.fn((event: string, fn: () => void) => {
      handlers[event] = fn
    }),
    show: vi.fn(),
    loadURL: vi.fn().mockResolvedValue(undefined),
    loadFile: vi.fn().mockResolvedValue(undefined),
    webContents: {
      setWindowOpenHandler: vi.fn((fn: () => unknown) => {
        openHandler = fn
      })
    }
  }
}

let dataDir: string
let cleanup: () => void
beforeEach(() => ({ dir: dataDir, cleanup } = tempDir()))
afterEach(() => cleanup())

function makeDeps(overrides: Partial<MainDeps> = {}) {
  const appHandlers: Record<string, () => void> = {}
  const ipcHandlers: Record<string, (...args: unknown[]) => unknown> = {}
  const setSpellCheckerEnabled = vi.fn()
  let requestFilter:
    ((details: { url: string }, cb: (r: { cancel: boolean }) => void) => void) | undefined
  const windows: ReturnType<typeof makeWindow>[] = []
  const openWindows: unknown[] = []

  const deps: MainDeps = {
    app: {
      whenReady: vi.fn().mockResolvedValue(undefined),
      on: vi.fn((event: string, fn: () => void) => {
        appHandlers[event] = fn
      }) as unknown as MainDeps['app']['on'],
      quit: vi.fn(),
      setPath: vi.fn(),
      getPath: vi.fn(() => dataDir),
      getName: () => 'RecipeBase',
      getVersion: () => '0.1.0'
    },
    ipcMain: {
      handle: vi.fn((channel: string, fn: (...args: unknown[]) => unknown) => {
        ipcHandlers[channel] = fn
      })
    },
    getSession: () =>
      ({
        setSpellCheckerEnabled,
        webRequest: {
          onBeforeRequest: vi.fn((fn: typeof requestFilter) => {
            requestFilter = fn
          })
        }
      }) as unknown as ReturnType<MainDeps['getSession']>,
    createWindow: vi.fn(() => {
      const window = makeWindow()
      windows.push(window)
      return window as unknown as BrowserWindow
    }),
    getAllWindows: () => openWindows,
    writeClipboard: vi.fn(),
    files: {
      showSaveDialog: vi.fn(async () => ({ canceled: true })),
      showOpenDialog: vi.fn(async () => ({ canceled: true, filePaths: [] })),
      readFile: vi.fn(),
      writeFile: vi.fn(),
      fileSize: vi.fn(),
      exists: vi.fn(() => false)
    },
    platform: 'win32',
    baseDir: '/out/main',
    ...overrides
  }

  return {
    deps,
    appHandlers,
    ipcHandlers,
    windows,
    openWindows,
    setSpellCheckerEnabled,
    filter: (url: string) => {
      let result: { cancel: boolean } | undefined
      requestFilter?.({ url }, (r) => (result = r))
      return result
    }
  }
}

describe('getAppInfo', () => {
  it('reports the app name, version and platform', () => {
    const { deps } = makeDeps({ platform: 'darwin' })
    expect(getAppInfo(deps)).toEqual({ name: 'RecipeBase', version: '0.1.0', platform: 'darwin' })
  })
})

describe('installNetworkGuard', () => {
  it('cancels remote requests and allows local ones', () => {
    const ctx = makeDeps()
    installNetworkGuard(ctx.deps)
    expect(ctx.filter('https://example.com')).toEqual({ cancel: true })
    expect(ctx.filter('file:///out/renderer/index.html')).toEqual({ cancel: false })
    expect(ctx.setSpellCheckerEnabled).toHaveBeenCalledWith(false)
  })

  it('allows the dev server while developing', () => {
    const ctx = makeDeps({ devServerUrl: 'http://localhost:5173' })
    installNetworkGuard(ctx.deps)
    expect(ctx.filter('http://localhost:5173/src/main.tsx')).toEqual({ cancel: false })
  })
})

describe('openMainWindow', () => {
  it('creates the window with the preload script, shows it when ready and loads the app', () => {
    const ctx = makeDeps()
    openMainWindow(ctx.deps)
    const window = ctx.windows[0]!
    expect(ctx.deps.createWindow).toHaveBeenCalledWith(
      expect.objectContaining({
        webPreferences: expect.objectContaining({
          preload: join('/out/main', '../preload/index.js')
        })
      })
    )
    expect(window.loadFile).toHaveBeenCalledWith(join('/out/renderer', 'index.html'))
    expect(window.show).not.toHaveBeenCalled()
    window.handlers['ready-to-show']!()
    expect(window.show).toHaveBeenCalled()
  })

  it('refuses to open new windows for links', () => {
    const ctx = makeDeps()
    openMainWindow(ctx.deps)
    expect(ctx.windows[0]!.openHandler!()).toEqual({ action: 'deny' })
  })
})

describe('startApp', () => {
  it('installs the guard, registers IPC and opens a window once ready', async () => {
    const ctx = makeDeps()
    await startApp(ctx.deps)
    expect(ctx.deps.app.whenReady).toHaveBeenCalled()
    expect(ctx.filter('https://example.com')).toEqual({ cancel: true })
    expect(ctx.ipcHandlers[IpcChannels.getAppInfo]!()).toEqual({
      name: 'RecipeBase',
      version: '0.1.0',
      platform: 'win32'
    })
    expect(ctx.windows).toHaveLength(1)
  })

  it('opens the recipe database in the app data folder and closes it on quit', async () => {
    const ctx = makeDeps()
    const db = await startApp(ctx.deps)
    expect(existsSync(join(dataDir, DATABASE_FILE))).toBe(true)
    expect(ctx.deps.app.getPath).toHaveBeenCalledWith('userData')
    const created = (await ctx.ipcHandlers[IpcChannels.createRecipe]!({}, { title: 'Soup' })) as {
      id: number
    }
    expect(ctx.ipcHandlers[IpcChannels.getRecipe]!({}, created.id)).toMatchObject({ title: 'Soup' })
    ctx.appHandlers['will-quit']!()
    expect(db.isOpen).toBe(false)
  })

  it('stores shopping lists and copies text to the clipboard', async () => {
    const ctx = makeDeps()
    const db = await startApp(ctx.deps)
    const list = (await ctx.ipcHandlers[IpcChannels.createShoppingList]!(
      {},
      { name: 'Groceries' }
    )) as {
      id: number
    }
    expect(ctx.ipcHandlers[IpcChannels.getShoppingList]!({}, list.id)).toMatchObject({
      name: 'Groceries'
    })
    expect(ctx.ipcHandlers[IpcChannels.getSettings]!({})).toEqual({ units: 'us' })
    expect(ctx.ipcHandlers[IpcChannels.updateSettings]!({}, { units: 'metric' })).toEqual({
      units: 'metric'
    })
    expect(() => ctx.ipcHandlers[IpcChannels.updateSettings]!({}, { units: 'cubits' })).toThrow()
    const withMilk = ctx.ipcHandlers[IpcChannels.addListItem]!({}, list.id, '1 cup milk') as {
      items: { quantity: number; unit: string }[]
    }
    expect(withMilk.items[0]).toMatchObject({ quantity: 240, unit: 'ml' })
    await expect(ctx.ipcHandlers[IpcChannels.chooseImportFiles]!({})).resolves.toBeNull()
    ctx.ipcHandlers[IpcChannels.copyText]!({}, '- [ ] milk')
    expect(ctx.deps.writeClipboard).toHaveBeenCalledWith('- [ ] milk')
    expect(() => ctx.ipcHandlers[IpcChannels.copyText]!({}, 42)).toThrow()
    db.close()
  })

  it('turns the spellchecker off in every new session', async () => {
    const ctx = makeDeps()
    await startApp(ctx.deps)
    const session = { setSpellCheckerEnabled: vi.fn(), setSpellCheckerLanguages: vi.fn() }
    ;(ctx.appHandlers['session-created'] as unknown as (s: typeof session) => void)(session)
    expect(session.setSpellCheckerEnabled).toHaveBeenCalledWith(false)
    expect(session.setSpellCheckerLanguages).toHaveBeenCalledWith([])
  })

  it('uses the default app data folder unless told otherwise', async () => {
    const ctx = makeDeps()
    await startApp(ctx.deps)
    expect(ctx.deps.app.setPath).not.toHaveBeenCalled()
  })

  it('stores app data in the given folder', async () => {
    const ctx = makeDeps({ userDataDir: '/tmp/profile' })
    await startApp(ctx.deps)
    expect(ctx.deps.app.setPath).toHaveBeenCalledWith('userData', '/tmp/profile')
  })

  it('quits when all windows close on Windows', async () => {
    const ctx = makeDeps({ platform: 'win32' })
    await startApp(ctx.deps)
    ctx.appHandlers['window-all-closed']!()
    expect(ctx.deps.app.quit).toHaveBeenCalled()
  })

  it('stays open when all windows close on macOS', async () => {
    const ctx = makeDeps({ platform: 'darwin' })
    await startApp(ctx.deps)
    ctx.appHandlers['window-all-closed']!()
    expect(ctx.deps.app.quit).not.toHaveBeenCalled()
  })

  it('reopens a window on activate only when none are open', async () => {
    const ctx = makeDeps({ platform: 'darwin' })
    await startApp(ctx.deps)
    ctx.openWindows.push({})
    ctx.appHandlers['activate']!()
    expect(ctx.windows).toHaveLength(1)
    ctx.openWindows.length = 0
    ctx.appHandlers['activate']!()
    expect(ctx.windows).toHaveLength(2)
  })
})
