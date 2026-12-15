import type {
  DeleteResult,
  Recipe,
  RecipeInput,
  RecipeSearch,
  RecipeSummary,
  TagCount
} from './recipe'

/** IPC channel names shared by the main process and the preload bridge. */
export const IpcChannels = {
  getAppInfo: 'app:get-info',
  listRecipes: 'recipes:list',
  getRecipe: 'recipes:get',
  createRecipe: 'recipes:create',
  updateRecipe: 'recipes:update',
  deleteRecipe: 'recipes:delete',
  searchRecipes: 'recipes:search',
  listTags: 'tags:list'
} as const

export interface AppInfo {
  name: string
  version: string
  platform: string
}

/** The API the preload script exposes to the renderer as `window.api`. */
export interface RecipeBaseApi {
  getAppInfo(): Promise<AppInfo>
  recipes: {
    list(): Promise<RecipeSummary[]>
    get(id: number): Promise<Recipe | null>
    create(input: RecipeInput): Promise<Recipe>
    update(id: number, input: RecipeInput): Promise<Recipe>
    delete(id: number): Promise<DeleteResult>
    search(query: RecipeSearch): Promise<RecipeSummary[]>
  }
  tags: {
    list(): Promise<TagCount[]>
  }
}
