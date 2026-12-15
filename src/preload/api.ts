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
    }
  }
}
