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

export const RecipeInputSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: optionalText(2_000),
  servings: optionalCount(1_000),
  prepMinutes: optionalCount(10_000),
  cookMinutes: optionalCount(10_000),
  instructions: optionalText(50_000),
  source: optionalText(500),
  ingredients: z.array(IngredientInputSchema).max(200).default([]),
  tags: TagListSchema
})

export const RecipeIdSchema = z.number().int().positive()

export type IngredientInput = z.input<typeof IngredientInputSchema>
export type Ingredient = z.output<typeof IngredientInputSchema> & { id: number }
export type RecipeInput = z.input<typeof RecipeInputSchema>
export type ValidRecipeInput = z.output<typeof RecipeInputSchema>

export interface Recipe extends Omit<ValidRecipeInput, 'ingredients'> {
  id: number
  ingredients: Ingredient[]
  createdAt: string
  updatedAt: string
}

export interface RecipeSummary {
  id: number
  title: string
  tags: string[]
  description: string | null
  servings: number | null
  totalMinutes: number | null
  ingredientCount: number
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
