import { vi } from 'vitest'
import type { RecipeBaseApi } from '@shared/ipc'
import type { RecipeInput } from '@shared/recipe'
// UI tests use the real repository on an in-memory database, so the fake behaves exactly like
// the app: same validation, search, components and errors.
import { openDatabase } from '../../../main/db/connection'
import { migrate } from '../../../main/db/migrations'
import { createRecipeRepository } from '../../../main/recipes/repository'
import { createShoppingRepository } from '../../../main/shopping/repository'
import { createSettingsRepository } from '../../../main/settings/repository'
import type { SettingsUpdate } from '@shared/settings'
import { AddRecipesSchema, type ListRecipeInput, type ShoppingListInput } from '@shared/shopping'

/** Runs `work` the way an IPC call would: async, with errors reworded as Electron does. */
async function ipc<T>(channel: string, work: () => T): Promise<T> {
  try {
    return structuredClone(work())
  } catch (error) {
    const { name, message } = error as Error
    throw new Error(`Error invoking remote method '${channel}': ${name}: ${message}`)
  }
}

/** An in-memory stand-in for the preload API, so UI tests run without Electron. */
export function createFakeApi(seed: RecipeInput[] = []) {
  const db = openDatabase(':memory:')
  migrate(db)
  const repo = createRecipeRepository(db)
  const settings = createSettingsRepository(db)
  const lists = createShoppingRepository(db, () => settings.get().units)
  seed.forEach((input) => repo.create(input))

  const api = {
    getAppInfo: vi.fn(async () => ({ name: 'RecipeBase', version: '0.1.0', platform: 'darwin' })),
    recipes: {
      list: vi.fn(() => ipc('recipes:list', () => repo.list())),
      search: vi.fn((query: Parameters<typeof repo.search>[0]) =>
        ipc('recipes:search', () => repo.search(query))
      ),
      get: vi.fn((id: number) => ipc('recipes:get', () => repo.get(id))),
      create: vi.fn((input: RecipeInput) => ipc('recipes:create', () => repo.create(input))),
      update: vi.fn((id: number, input: RecipeInput) =>
        ipc('recipes:update', () => repo.update(id, input))
      ),
      delete: vi.fn((id: number) => ipc('recipes:delete', () => repo.delete(id)))
    },
    tags: {
      list: vi.fn(() => ipc('tags:list', () => repo.listTags()))
    },
    shopping: {
      list: vi.fn(() => ipc('shopping:list', () => lists.list())),
      get: vi.fn((id: number) => ipc('shopping:get', () => lists.get(id))),
      create: vi.fn((input: ShoppingListInput) =>
        ipc('shopping:create', () => lists.create(input))
      ),
      rename: vi.fn((id: number, name: string) =>
        ipc('shopping:rename', () => lists.rename(id, name))
      ),
      delete: vi.fn((id: number) => ipc('shopping:delete', () => lists.delete(id))),
      addRecipes: vi.fn((id: number, recipes: ListRecipeInput[]) =>
        ipc('shopping:add-recipes', () => lists.addRecipes(id, AddRecipesSchema.parse(recipes)))
      ),
      addItem: vi.fn((id: number, text: string) =>
        ipc('shopping:add-item', () => lists.addItem(id, text))
      ),
      setChecked: vi.fn((itemId: number, checked: boolean) =>
        ipc('shopping:set-checked', () => lists.setChecked(itemId, checked))
      ),
      deleteItem: vi.fn((itemId: number) =>
        ipc('shopping:delete-item', () => lists.deleteItem(itemId))
      ),
      clearChecked: vi.fn((id: number) =>
        ipc('shopping:clear-checked', () => lists.clearChecked(id))
      )
    },
    settings: {
      get: vi.fn(() => ipc('settings:get', () => settings.get())),
      update: vi.fn((changes: SettingsUpdate) =>
        ipc('settings:update', () => settings.update(changes))
      )
    },
    copyText: vi.fn(async (_text: string) => {})
  } satisfies RecipeBaseApi

  window.api = api
  return api
}
