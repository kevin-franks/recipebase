import { IpcChannels, type RecipeBaseApi } from '@shared/ipc'

type Invoke = (channel: string, ...args: unknown[]) => Promise<unknown>

export function createApi(invoke: Invoke): RecipeBaseApi {
  return {
    getAppInfo: () => invoke(IpcChannels.getAppInfo) as ReturnType<RecipeBaseApi['getAppInfo']>
  }
}
