import { IpcChannels, type RecipeBaseApi } from '@shared/ipc'

type Invoke = (channel: string, ...args: unknown[]) => Promise<unknown>

export function createApi(invoke: Invoke): RecipeBaseApi {
  const call = <T>(channel: string, ...args: unknown[]) => invoke(channel, ...args) as Promise<T>
  return {
    getAppInfo: () => call(IpcChannels.getAppInfo),
    recipes: {
      list: () => call(IpcChannels.listRecipes),
      get: (id) => call(IpcChannels.getRecipe, id),
      create: (input) => call(IpcChannels.createRecipe, input),
      update: (id, input) => call(IpcChannels.updateRecipe, id, input),
      delete: (id) => call(IpcChannels.deleteRecipe, id),
      search: (query) => call(IpcChannels.searchRecipes, query)
    },
    tags: {
      list: () => call(IpcChannels.listTags)
    },
    shopping: {
      list: () => call(IpcChannels.listShoppingLists),
      get: (id) => call(IpcChannels.getShoppingList, id),
      create: (input) => call(IpcChannels.createShoppingList, input),
      rename: (id, name) => call(IpcChannels.renameShoppingList, id, name),
      delete: (id) => call(IpcChannels.deleteShoppingList, id),
      addRecipes: (id, recipes) => call(IpcChannels.addRecipesToList, id, recipes),
      addItem: (id, text) => call(IpcChannels.addListItem, id, text),
      setChecked: (itemId, checked) => call(IpcChannels.setListItemChecked, itemId, checked),
      deleteItem: (itemId) => call(IpcChannels.deleteListItem, itemId),
      clearChecked: (id) => call(IpcChannels.clearCheckedItems, id)
    },
    settings: {
      get: () => call(IpcChannels.getSettings),
      update: (changes) => call(IpcChannels.updateSettings, changes)
    },
    sharing: {
      export: (ids) => call(IpcChannels.exportRecipes, ids),
      chooseFiles: () => call(IpcChannels.chooseImportFiles),
      import: (request) => call(IpcChannels.importRecipes, request)
    },
    copyText: (text) => call(IpcChannels.copyText, text)
  }
}
