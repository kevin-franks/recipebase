import type { IpcMain } from 'electron'
import { IpcChannels } from '@shared/ipc'
import { RecipeIdSchema, RecipeInputSchema, RecipeSearchSchema } from '@shared/recipe'
import type { RecipeRepository } from './repository'

/** Registers the recipe IPC handlers. Every argument from the UI is validated before use. */
export function registerRecipeHandlers(
  ipcMain: Pick<IpcMain, 'handle'>,
  recipes: RecipeRepository
) {
  ipcMain.handle(IpcChannels.listRecipes, () => recipes.list())
  ipcMain.handle(IpcChannels.getRecipe, (_event, id: unknown) =>
    recipes.get(RecipeIdSchema.parse(id))
  )
  ipcMain.handle(IpcChannels.createRecipe, (_event, input: unknown) =>
    recipes.create(RecipeInputSchema.parse(input))
  )
  ipcMain.handle(IpcChannels.updateRecipe, (_event, id: unknown, input: unknown) =>
    recipes.update(RecipeIdSchema.parse(id), RecipeInputSchema.parse(input))
  )
  ipcMain.handle(IpcChannels.deleteRecipe, (_event, id: unknown) =>
    recipes.delete(RecipeIdSchema.parse(id))
  )
  ipcMain.handle(IpcChannels.searchRecipes, (_event, query: unknown) =>
    recipes.search(RecipeSearchSchema.parse(query))
  )
  ipcMain.handle(IpcChannels.listTags, () => recipes.listTags())
}
