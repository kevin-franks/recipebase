import { vi } from 'vitest'
import type { RecipeBaseApi } from '@shared/ipc'
import {
  RecipeInputSchema,
  RecipeSearchSchema,
  type Recipe,
  type RecipeInput,
  type RecipeSearch,
  type RecipeSummary
} from '@shared/recipe'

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
      tags: [...valid.tags].sort(),
      id,
      ingredients: valid.ingredients.map((i) => ({ ...i, id: nextIngredientId++ })),
      createdAt: createdAt ?? now,
      updatedAt: now
    }
    store.set(id, recipe)
    return structuredClone(recipe)
  }

  const summary = (r: Recipe): RecipeSummary => ({
    id: r.id,
    title: r.title,
    tags: r.tags,
    description: r.description,
    servings: r.servings,
    totalMinutes:
      r.prepMinutes === null && r.cookMinutes === null
        ? null
        : (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0),
    ingredientCount: r.ingredients.length,
    updatedAt: r.updatedAt
  })

  /** A simple substring search, close enough to the real FTS search for UI tests. */
  const search = (query: RecipeSearch) => {
    const { text, tags, match } = RecipeSearchSchema.parse(query)
    const words = text.toLowerCase().split(/\s+/).filter(Boolean)
    return [...store.values()]
      .filter((r) => {
        const haystack = [
          r.title,
          r.description ?? '',
          ...r.ingredients.map((i) => i.name),
          ...r.tags
        ]
          .join(' ')
          .toLowerCase()
        const textOk = words.every((w) => haystack.includes(w))
        const tagsOk =
          tags.length === 0 ||
          (match === 'all'
            ? tags.every((t) => r.tags.includes(t))
            : tags.some((t) => r.tags.includes(t)))
        return textOk && tagsOk
      })
      .sort((a, b) => a.title.localeCompare(b.title))
      .map(summary)
  }

  seed.forEach((input) => save(nextId++, input))

  const api = {
    getAppInfo: vi.fn(async () => ({ name: 'RecipeBase', version: '0.1.0', platform: 'darwin' })),
    recipes: {
      list: vi.fn(async () => search({})),
      search: vi.fn(async (query: RecipeSearch) => search(query)),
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
    },
    tags: {
      list: vi.fn(async () => {
        const counts = new Map<string, number>()
        for (const r of store.values())
          for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
        return [...counts.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([name, count]) => ({ name, count }))
      })
    }
  } satisfies RecipeBaseApi

  window.api = api
  return api
}
