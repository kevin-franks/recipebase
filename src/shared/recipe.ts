import { z } from 'zod'

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .default(null)

const optionalCount = (max: number) => z.number().int().min(0).max(max).nullable().default(null)

export const IngredientInputSchema = z.object({
  quantity: z.number().positive().max(100_000).nullable().default(null),
  unit: optionalText(40),
  name: z.string().trim().min(1, 'Ingredient name is required').max(200),
  note: optionalText(200)
})

/** Tags are stored lowercase with single spaces, so "Quick  Dinner" and "quick dinner" match. */
export function normalizeTag(tag: string): string {
  return tag.trim().replace(/\s+/g, ' ').toLowerCase()
}

export const TagSchema = z
  .string()
  .transform(normalizeTag)
  .pipe(z.string().min(1, 'Tag cannot be empty').max(40, 'Tags can be up to 40 characters'))

const TagListSchema = z
  .array(TagSchema)
  .max(30, 'A recipe can have up to 30 tags')
  .transform((tags) => [...new Set(tags)])
  .default([])

/** Components can nest this many levels: a pie that includes a crust is one level. */
export const MAX_COMPONENT_DEPTH = 3

export const ComponentInputSchema = z.object({
  recipeId: z.number().int().positive(),
  amount: z.number().positive('Amount must be more than 0').max(100).default(1)
})

export const RecipeInputSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: optionalText(2_000),
  servings: optionalCount(1_000),
  prepMinutes: optionalCount(10_000),
  cookMinutes: optionalCount(10_000),
  instructions: optionalText(50_000),
  source: optionalText(500),
  ingredients: z.array(IngredientInputSchema).max(200).default([]),
  tags: TagListSchema,
  components: z
    .array(ComponentInputSchema)
    .max(20, 'A recipe can include up to 20 other recipes')
    .refine(
      (components) => new Set(components.map((c) => c.recipeId)).size === components.length,
      'Each recipe can only be included once'
    )
    .default([])
})

export const RecipeIdSchema = z.number().int().positive()

export type IngredientInput = z.input<typeof IngredientInputSchema>
export type Ingredient = z.output<typeof IngredientInputSchema> & { id: number }
export type RecipeInput = z.input<typeof RecipeInputSchema>
export type ValidRecipeInput = z.output<typeof RecipeInputSchema>

export type ComponentInput = z.input<typeof ComponentInputSchema>

export interface RecipeRef {
  id: number
  title: string
}

export interface Component {
  recipeId: number
  title: string
  amount: number
}

/**
 * One block of a recipe as it is cooked: each included recipe, then the recipe's own part.
 * Quantities are already multiplied by the amounts of every recipe that includes it.
 */
export interface RecipeSection {
  recipeId: number
  title: string
  /** The total multiplier, e.g. 2 for a crust included twice. */
  amount: number
  /** 0 for the recipe itself, 1 for something it includes, 2 for what that includes, and so on. */
  depth: number
  ingredients: Ingredient[]
  instructions: string | null
}

export interface Recipe extends Omit<ValidRecipeInput, 'ingredients' | 'components'> {
  id: number
  ingredients: Ingredient[]
  components: Component[]
  /** Recipes that include this one directly. */
  usedIn: RecipeRef[]
  /** Included recipes first (depth-first, in order), then this recipe's own section. */
  sections: RecipeSection[]
  createdAt: string
  updatedAt: string
}

export interface DeleteResult {
  deleted: boolean
  /** When not deleted because other recipes include it, those recipes. */
  usedIn: RecipeRef[]
}

export interface RecipeSummary {
  id: number
  title: string
  tags: string[]
  description: string | null
  servings: number | null
  totalMinutes: number | null
  ingredientCount: number
  /** Titles of the recipes this one includes directly. */
  includes: string[]
  updatedAt: string
}

export const RecipeSearchSchema = z.object({
  text: z.string().max(200).default(''),
  tags: z.array(TagSchema).max(30).default([]),
  match: z.enum(['all', 'any']).default('all')
})

export type RecipeSearch = z.input<typeof RecipeSearchSchema>

export interface TagCount {
  name: string
  count: number
}

/**
 * Errors meant for the person (such as a recipe that would include itself) carry this name.
 * Electron passes only the message text across IPC, so the UI finds them by this marker.
 */
export const USER_ERROR_NAME = 'RecipeBaseError'

export function userErrorMessage(error: unknown): string | null {
  const message = error instanceof Error ? error.message : String(error)
  const marker = `${USER_ERROR_NAME}: `
  const index = message.indexOf(marker)
  return index === -1 ? null : message.slice(index + marker.length)
}
