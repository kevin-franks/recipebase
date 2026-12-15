import { IpcChannels } from '@shared/ipc'
import { createApi } from './api'

describe('createApi', () => {
  it('asks the main process for app info over IPC', async () => {
    const info = { name: 'RecipeBase', version: '0.1.0', platform: 'darwin' }
    const invoke = vi.fn().mockResolvedValue(info)
    await expect(createApi(invoke).getAppInfo()).resolves.toEqual(info)
    expect(invoke).toHaveBeenCalledWith(IpcChannels.getAppInfo)
  })
})
