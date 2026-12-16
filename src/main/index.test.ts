import { join } from 'node:path'
import { tempDir } from './test-utils'

const startApp = vi.fn().mockResolvedValue(undefined)
const BrowserWindow = Object.assign(vi.fn(), {
  getAllWindows: vi.fn(() => ['w']),
  getFocusedWindow: vi.fn((): unknown => null)
})
const electron = {
  app: { name: 'app' },
  ipcMain: { name: 'ipc' },
  session: { defaultSession: { name: 'session' } },
  clipboard: { writeText: vi.fn() },
  dialog: {
    showSaveDialog: vi.fn(async () => ({ canceled: true })),
    showOpenDialog: vi.fn(async () => ({ canceled: true, filePaths: [] }))
  },
  BrowserWindow
}

vi.mock('electron', () => electron)
vi.mock('./app', () => ({ startApp }))

type Deps = Parameters<typeof import('./app').startApp>[0]
let deps: Deps

beforeAll(async () => {
  process.env['ELECTRON_RENDERER_URL'] = 'http://localhost:5173'
  process.env['RECIPEBASE_USER_DATA_DIR'] = '/tmp/profile'
  await import('./index')
  deps = startApp.mock.calls[0]![0] as Deps
  delete process.env['ELECTRON_RENDERER_URL']
  delete process.env['RECIPEBASE_USER_DATA_DIR']
})

describe('main entry point', () => {
  it('starts the app with the real Electron modules', () => {
    expect(deps.app).toBe(electron.app)
    expect(deps.ipcMain).toBe(electron.ipcMain)
    expect(deps.getSession()).toBe(electron.session.defaultSession)
    expect(deps.getAllWindows()).toEqual(['w'])
    deps.writeClipboard('milk')
    expect(electron.clipboard.writeText).toHaveBeenCalledWith('milk')
    deps.createWindow({ width: 1 })
    expect(BrowserWindow).toHaveBeenCalledWith({ width: 1 })
    expect(deps.platform).toBe(process.platform)
    expect(deps.devServerUrl).toBe('http://localhost:5173')
    expect(deps.userDataDir).toBe('/tmp/profile')
  })

  it('opens dialogs over the focused window, and reads and writes files', async () => {
    const { files } = deps
    await files.showSaveDialog({ title: 'a' })
    await files.showOpenDialog({ title: 'b' })
    expect(electron.dialog.showSaveDialog).toHaveBeenLastCalledWith({ title: 'a' })
    expect(electron.dialog.showOpenDialog).toHaveBeenLastCalledWith({ title: 'b' })
    BrowserWindow.getFocusedWindow.mockReturnValue('window')
    await files.showSaveDialog({ title: 'c' })
    await files.showOpenDialog({ title: 'd' })
    expect(electron.dialog.showSaveDialog).toHaveBeenLastCalledWith('window', { title: 'c' })
    expect(electron.dialog.showOpenDialog).toHaveBeenLastCalledWith('window', { title: 'd' })

    const { dir, cleanup } = tempDir()
    const path = join(dir, 'pie.md')
    expect(files.exists(path)).toBe(false)
    await files.writeFile(path, '# Pie\n')
    expect(files.exists(path)).toBe(true)
    await expect(files.readFile(path)).resolves.toBe('# Pie\n')
    await expect(files.fileSize(path)).resolves.toBe(6)
    cleanup()
  })
})
