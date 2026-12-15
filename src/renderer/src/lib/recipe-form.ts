import { formatQuantity, parseQuantity } from '@shared/quantity'
import { RecipeInputSchema, type Recipe, type RecipeInput } from '@shared/recipe'

export interface IngredientFields {
  key: string
  quantity: string
  unit: string
  name: string
  note: string
}

export interface ComponentFields {
  key: string
  /** The included recipe's id as text, or '' when none is chosen yet. */
  recipeId: string
  amount: string
}

export interface RecipeFormValues {
  title: string
  description: string
  servings: string
  prepMinutes: string
  cookMinutes: string
  instructions: string
  source: string
  tags: string[]
  ingredients: IngredientFields[]
  components: ComponentFields[]
}

export type RecipeFormErrors = Partial<Record<string, string>>

let nextKey = 0
export function emptyIngredient(): IngredientFields {
  nextKey += 1
  return { key: `ingredient-${nextKey}`, quantity: '', unit: '', name: '', note: '' }
}

export function emptyComponent(): ComponentFields {
  nextKey += 1
  return { key: `component-${nextKey}`, recipeId: '', amount: '1' }
}

export function toFormValues(recipe: Recipe | null): RecipeFormValues {
  const text = (value: string | number | null) => (value === null ? '' : String(value))
  return {
    title: recipe?.title ?? '',
    description: text(recipe?.description ?? null),
    servings: text(recipe?.servings ?? null),
    prepMinutes: text(recipe?.prepMinutes ?? null),
    cookMinutes: text(recipe?.cookMinutes ?? null),
    instructions: text(recipe?.instructions ?? null),
    source: text(recipe?.source ?? null),
    tags: recipe?.tags ?? [],
    ingredients: recipe?.ingredients.length
      ? recipe.ingredients.map((i) => ({
          ...emptyIngredient(),
          quantity: formatQuantity(i.quantity),
          unit: i.unit ?? '',
          name: i.name,
          note: i.note ?? ''
        }))
      : [emptyIngredient()],
    components: (recipe?.components ?? []).map((c) => ({
      ...emptyComponent(),
      recipeId: String(c.recipeId),
      amount: formatQuantity(c.amount)
    }))
  }
}

export function isFilled(ingredient: IngredientFields): boolean {
  return [ingredient.quantity, ingredient.unit, ingredient.name, ingredient.note].some(
    (value) => value.trim() !== ''
  )
}

function wholeNumber(text: string, field: string, errors: RecipeFormErrors): number | null {
  const value = text.trim()
  if (value === '') return null
  if (!/^\d+$/.test(value)) {
    errors[field] = 'Enter a whole number'
    return null
  }
  return Number(value)
}

/** Turns form text into a validated recipe, or returns the errors to show beside each field. */
export function fromFormValues(
  values: RecipeFormValues
): { ok: true; input: RecipeInput } | { ok: false; errors: RecipeFormErrors } {
  const errors: RecipeFormErrors = {}
  const ingredients = values.ingredients.filter(isFilled).map((i, index) => {
    const quantity = parseQuantity(i.quantity)
    if (Number.isNaN(quantity))
      errors[`ingredients.${index}.quantity`] = 'Use a number like 2, 1/2 or 1 1/2'
    if (i.name.trim() === '') errors[`ingredients.${index}.name`] = 'Ingredient name is required'
    return {
      quantity: Number.isNaN(quantity) ? null : quantity,
      unit: i.unit,
      name: i.name,
      note: i.note
    }
  })

  const components = values.components.map((c, index) => {
    if (c.recipeId === '') errors[`components.${index}.recipeId`] = 'Choose a recipe'
    const amount = parseQuantity(c.amount)
    if (amount === null || Number.isNaN(amount) || amount <= 0 || amount > 100) {
      errors[`components.${index}.amount`] = 'Use an amount like 1, 2 or 1/2 (up to 100)'
    }
    return { recipeId: Number(c.recipeId), amount: amount ?? 1 }
  })

  const input: RecipeInput = {
    title: values.title,
    description: values.description,
    servings: wholeNumber(values.servings, 'servings', errors),
    prepMinutes: wholeNumber(values.prepMinutes, 'prepMinutes', errors),
    cookMinutes: wholeNumber(values.cookMinutes, 'cookMinutes', errors),
    instructions: values.instructions,
    source: values.source,
    tags: values.tags,
    ingredients,
    components
  }

  const parsed = RecipeInputSchema.safeParse(input)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      // Tag errors are shown once for the whole field, whichever tag caused them.
      // Included-recipe rows are checked above; only the list-wide rule (no repeats) comes from here.
      if (issue.path[0] === 'components' && issue.path.length > 1) continue
      const path = ['tags', 'components'].includes(String(issue.path[0]))
        ? String(issue.path[0])
        : issue.path.join('.')
      errors[path] ??= issue.message
    }
  }

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, input }
}
