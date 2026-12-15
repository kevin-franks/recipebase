import type { RecipeBaseApi } from '../shared/ipc'

declare global {
  interface Window {
    api: RecipeBaseApi
  }
}
