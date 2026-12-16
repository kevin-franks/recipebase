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

  it('sends each shopping list call to its own channel with its arguments', async () => {
    const invoke = vi.fn().mockResolvedValue('ok')
    const { shopping, copyText } = createApi(invoke)
    await shopping.list()
    await shopping.get(1)
    await shopping.create({ name: 'Groceries' })
    await shopping.rename(1, 'Party')
    await shopping.delete(1)
    await shopping.addRecipes(1, [{ recipeId: 2 }])
    await shopping.addItem(1, 'milk')
    await shopping.setChecked(5, true)
    await shopping.deleteItem(5)
    await shopping.clearChecked(1)
    await copyText('hello')
    await createApi(invoke).settings.get()
    await createApi(invoke).settings.update({ units: 'metric' })
    await createApi(invoke).sharing.export([1, 2])
    await createApi(invoke).sharing.chooseFiles()
    await createApi(invoke).sharing.import([{ key: '1' }])
    expect(invoke.mock.calls).toEqual([
      [IpcChannels.listShoppingLists],
      [IpcChannels.getShoppingList, 1],
      [IpcChannels.createShoppingList, { name: 'Groceries' }],
      [IpcChannels.renameShoppingList, 1, 'Party'],
      [IpcChannels.deleteShoppingList, 1],
      [IpcChannels.addRecipesToList, 1, [{ recipeId: 2 }]],
      [IpcChannels.addListItem, 1, 'milk'],
      [IpcChannels.setListItemChecked, 5, true],
      [IpcChannels.deleteListItem, 5],
      [IpcChannels.clearCheckedItems, 1],
      [IpcChannels.copyText, 'hello'],
      [IpcChannels.getSettings],
      [IpcChannels.updateSettings, { units: 'metric' }],
      [IpcChannels.exportRecipes, [1, 2]],
      [IpcChannels.chooseImportFiles],
      [IpcChannels.importRecipes, [{ key: '1' }]]
    ])
  })
})
