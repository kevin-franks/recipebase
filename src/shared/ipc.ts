/** IPC channel names shared by the main process and the preload bridge. */
export const IpcChannels = {
  getAppInfo: 'app:get-info'
} as const

export interface AppInfo {
  name: string
  version: string
  platform: string
}

/** The API the preload script exposes to the renderer as `window.api`. */
export interface RecipeBaseApi {
  getAppInfo(): Promise<AppInfo>
}
