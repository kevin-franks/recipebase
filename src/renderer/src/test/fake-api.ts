import { vi } from 'vitest'
import type { RecipeBaseApi } from '@shared/ipc'
import { RecipeInputSchema, type Recipe, type RecipeInput } from '@shared/recipe'

/** An in-memory stand-in for the preload API, so UI tests run without Electron. */
export function createFakeApi(seed: RecipeInput[] = []) {
  const store = new Map<number, Recipe>()
  let nextId = 1
  let nextIngredientId = 1

  const save = (id: number, input: RecipeInput, createdAt?: string): Recipe => {
    const valid = RecipeInputSchema.parse(input)
    const now = new Date().toISOString()
    const recipe: Recipe = {
      ...valid,
      id,
      ingredients: valid.ingredients.map((i) => ({ ...i, id: nextIngredientId++ })),
      createdAt: createdAt ?? now,
      updatedAt: now
    }
    store.set(id, recipe)
    return structuredClone(recipe)
  }

  seed.forEach((input) => save(nextId++, input))

  const api = {
    getAppInfo: vi.fn(async () => ({ name: 'RecipeBase', version: '0.1.0', platform: 'darwin' })),
    recipes: {
      list: vi.fn(async () =>
        [...store.values()]
          .sort((a, b) => a.title.localeCompare(b.title))
          .map((r) => ({
            id: r.id,
            title: r.title,
            description: r.description,
            servings: r.servings,
            totalMinutes:
              r.prepMinutes === null && r.cookMinutes === null
                ? null
                : (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0),
            ingredientCount: r.ingredients.length,
            updatedAt: r.updatedAt
          }))
      ),
      get: vi.fn(async (id: number) => {
        const recipe = store.get(id)
        return recipe ? structuredClone(recipe) : null
      }),
      create: vi.fn(async (input: RecipeInput) => save(nextId++, input)),
      update: vi.fn(async (id: number, input: RecipeInput) => {
        const existing = store.get(id)
        if (!existing) throw new Error(`Recipe ${id} not found`)
        return save(id, input, existing.createdAt)
      }),
      delete: vi.fn(async (id: number) => store.delete(id))
    }
  } satisfies RecipeBaseApi

  window.api = api
  return api
}
