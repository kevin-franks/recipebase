import { vi } from 'vitest'
import type { RecipeBaseApi } from '@shared/ipc'
import type { RecipeInput } from '@shared/recipe'
// UI tests use the real repository on an in-memory database, so the fake behaves exactly like
// the app: same validation, search, components and errors.
import { openDatabase } from '../../../main/db/connection'
import { migrate } from '../../../main/db/migrations'
import { createRecipeRepository } from '../../../main/recipes/repository'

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
    }
  } satisfies RecipeBaseApi

  window.api = api
  return api
}
