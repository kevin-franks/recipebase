import { join } from 'node:path'
import { loadRenderer, mainWindowOptions } from './window'

describe('mainWindowOptions', () => {
  it('uses a secure, sandboxed renderer with the given preload script', () => {
    const options = mainWindowOptions('/app/preload.js')
    expect(options.webPreferences).toEqual({
      preload: '/app/preload.js',
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    })
    expect(options.show).toBe(false)
    expect(options.title).toBe('RecipeBase')
  })
})

describe('loadRenderer', () => {
  const makeWindow = () => ({
    loadURL: vi.fn().mockResolvedValue(undefined),
    loadFile: vi.fn().mockResolvedValue(undefined)
  })

  it('loads the dev server URL while developing', async () => {
    const window = makeWindow()
    await loadRenderer(window, '/out/renderer', 'http://localhost:5173')
    expect(window.loadURL).toHaveBeenCalledWith('http://localhost:5173')
    expect(window.loadFile).not.toHaveBeenCalled()
  })

  it('loads the bundled index.html otherwise', async () => {
    const window = makeWindow()
    await loadRenderer(window, '/out/renderer')
    expect(window.loadFile).toHaveBeenCalledWith(join('/out/renderer', 'index.html'))
    expect(window.loadURL).not.toHaveBeenCalled()
  })
})
