import type {
  DeleteResult,
  Recipe,
  RecipeInput,
  RecipeSearch,
  RecipeSummary,
  TagCount
} from './recipe'
import type { AppSettings, SettingsUpdate } from './settings'
import type { ExportResult, ImportChoice, ImportRequest, ImportResult } from './sharing'
import type {
  ListRecipeInput,
  ShoppingList,
  ShoppingListInput,
  ShoppingListSummary
} from './shopping'

/** IPC channel names shared by the main process and the preload bridge. */
export const IpcChannels = {
  getAppInfo: 'app:get-info',
  listRecipes: 'recipes:list',
  getRecipe: 'recipes:get',
  createRecipe: 'recipes:create',
  updateRecipe: 'recipes:update',
  deleteRecipe: 'recipes:delete',
  searchRecipes: 'recipes:search',
  listTags: 'tags:list',
  listShoppingLists: 'shopping:list',
  getShoppingList: 'shopping:get',
  createShoppingList: 'shopping:create',
  renameShoppingList: 'shopping:rename',
  deleteShoppingList: 'shopping:delete',
  addRecipesToList: 'shopping:add-recipes',
  addListItem: 'shopping:add-item',
  setListItemChecked: 'shopping:set-checked',
  deleteListItem: 'shopping:delete-item',
  clearCheckedItems: 'shopping:clear-checked',
  copyText: 'clipboard:write-text',
  getSettings: 'settings:get',
  updateSettings: 'settings:update',
  exportRecipes: 'sharing:export',
  chooseImportFiles: 'sharing:choose-import',
  importRecipes: 'sharing:import'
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
  shopping: {
    list(): Promise<ShoppingListSummary[]>
    get(id: number): Promise<ShoppingList | null>
    create(input: ShoppingListInput): Promise<ShoppingList>
    rename(id: number, name: string): Promise<ShoppingList>
    delete(id: number): Promise<boolean>
    addRecipes(id: number, recipes: ListRecipeInput[]): Promise<ShoppingList>
    addItem(id: number, text: string): Promise<ShoppingList>
    setChecked(itemId: number, checked: boolean): Promise<ShoppingList>
    deleteItem(itemId: number): Promise<ShoppingList>
    clearChecked(id: number): Promise<ShoppingList>
  }
  settings: {
    get(): Promise<AppSettings>
    update(changes: SettingsUpdate): Promise<AppSettings>
  }
  sharing: {
    /** Saves recipes as markdown: one asks where to save the file, several ask for a folder. */
    export(ids: number[]): Promise<ExportResult>
    /** Asks for files to import and reads them for a preview. Null if nothing was chosen. */
    chooseFiles(): Promise<ImportChoice | null>
    import(request: ImportRequest): Promise<ImportResult>
  }
  /** Copies text to the system clipboard. */
  copyText(text: string): Promise<void>
}
