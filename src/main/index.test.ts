const startApp = vi.fn().mockResolvedValue(undefined)
const BrowserWindow = Object.assign(vi.fn(), { getAllWindows: vi.fn(() => ['w']) })
const electron = {
  app: { name: 'app' },
  ipcMain: { name: 'ipc' },
  session: { defaultSession: { name: 'session' } },
  clipboard: { writeText: vi.fn() },
  BrowserWindow
}

vi.mock('electron', () => electron)
vi.mock('./app', () => ({ startApp }))

describe('main entry point', () => {
  it('starts the app with the real Electron modules', async () => {
    process.env['ELECTRON_RENDERER_URL'] = 'http://localhost:5173'
    process.env['RECIPEBASE_USER_DATA_DIR'] = '/tmp/profile'
    await import('./index')
    const deps = startApp.mock.calls[0]![0]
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
    delete process.env['ELECTRON_RENDERER_URL']
    delete process.env['RECIPEBASE_USER_DATA_DIR']
  })
})
