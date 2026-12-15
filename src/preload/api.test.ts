import { IpcChannels } from '@shared/ipc'
import { createApi } from './api'

describe('createApi', () => {
  it('asks the main process for app info over IPC', async () => {
    const info = { name: 'RecipeBase', version: '0.1.0', platform: 'darwin' }
    const invoke = vi.fn().mockResolvedValue(info)
    await expect(createApi(invoke).getAppInfo()).resolves.toEqual(info)
    expect(invoke).toHaveBeenCalledWith(IpcChannels.getAppInfo)
  })

  it('sends each recipe call to its own channel with its arguments', async () => {
    const invoke = vi.fn().mockResolvedValue('ok')
    const { recipes, tags } = createApi(invoke)
    await recipes.list()
    await recipes.get(1)
    await recipes.create({ title: 'Soup' })
    await recipes.update(1, { title: 'Stew' })
    await expect(recipes.delete(1)).resolves.toBe('ok')
    await recipes.search({ text: 'soup' })
    await tags.list()
    expect(invoke.mock.calls).toEqual([
      [IpcChannels.listRecipes],
      [IpcChannels.getRecipe, 1],
      [IpcChannels.createRecipe, { title: 'Soup' }],
      [IpcChannels.updateRecipe, 1, { title: 'Stew' }],
      [IpcChannels.deleteRecipe, 1],
      [IpcChannels.searchRecipes, { text: 'soup' }],
      [IpcChannels.listTags]
    ])
  })
})
