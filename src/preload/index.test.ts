const exposeInMainWorld = vi.fn()
const invoke = vi.fn().mockResolvedValue({ version: '0.1.0' })

vi.mock('electron', () => ({ contextBridge: { exposeInMainWorld }, ipcRenderer: { invoke } }))

describe('preload script', () => {
  it('exposes the API as window.api, backed by ipcRenderer.invoke', async () => {
    await import('./index')
    expect(exposeInMainWorld).toHaveBeenCalledWith('api', expect.any(Object))
    const api = exposeInMainWorld.mock.calls[0]![1]
    await expect(api.getAppInfo()).resolves.toEqual({ version: '0.1.0' })
    expect(invoke).toHaveBeenCalledWith('app:get-info')
  })
})
