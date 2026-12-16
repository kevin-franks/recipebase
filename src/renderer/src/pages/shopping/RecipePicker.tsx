import { useEffect, useId, useState } from 'react'
import type { RecipeSummary } from '@shared/recipe'
import { parseQuantity } from '@shared/quantity'
import type { ListRecipeInput } from '@shared/shopping'
import { Input } from '@renderer/components/ui/input'

/** The amount typed for each picked recipe: servings when the recipe has them, else batches. */
export type Picked = Map<number, string>

interface RecipePickerProps {
  picked: Picked
  onChange: (picked: Picked) => void
  /** Amounts that could not be read, by recipe id. */
  errors?: Set<number>
}

/** Turns picked recipes into list input, or the ids whose amount could not be read. */
export function pickedToInput(
  picked: Picked,
  recipes: RecipeSummary[]
): { ok: true; recipes: ListRecipeInput[] } | { ok: false; errors: Set<number> } {
  const errors = new Set<number>()
  const input: ListRecipeInput[] = []
  for (const [recipeId, text] of picked) {
    const servings = recipes.find((r) => r.id === recipeId)?.servings ?? null
    const amount = parseQuantity(text)
    const scale = amount === null ? Number.NaN : servings ? amount / servings : amount
    if (Number.isNaN(scale) || scale <= 0 || scale > 100) errors.add(recipeId)
    else input.push({ recipeId, scale })
  }
  return errors.size > 0 ? { ok: false, errors } : { ok: true, recipes: input }
}

/** Loads the recipe list once for a picker and its form. */
export function useRecipeOptions(): RecipeSummary[] | null | 'error' {
  const [recipes, setRecipes] = useState<RecipeSummary[] | null | 'error'>(null)
  useEffect(() => {
    let active = true
    window.api.recipes
      .list()
      .then((list) => active && setRecipes(list))
      .catch(() => active && setRecipes('error'))
    return () => {
      active = false
    }
  }, [])
  return recipes
}

/** A filterable checklist of recipes, with servings (or batches) for each one picked. */
export function RecipePicker({
  recipes,
  picked,
  onChange,
  errors = new Set()
}: RecipePickerProps & { recipes: RecipeSummary[] }) {
  const [filter, setFilter] = useState('')
  const filterId = useId()
  const shown = recipes.filter((r) => r.title.toLowerCase().includes(filter.trim().toLowerCase()))

  function toggle(recipe: RecipeSummary, on: boolean) {
    const next = new Map(picked)
    if (on) next.set(recipe.id, String(recipe.servings ?? 1))
    else next.delete(recipe.id)
    onChange(next)
  }

  if (recipes.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        You have no recipes yet. You can still make a list and type items into it.
      </p>
    )
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium">Recipes</legend>
      <label htmlFor={filterId} className="sr-only">
        Find a recipe
      </label>
      <Input
        id={filterId}
        type="search"
        placeholder="Find a recipe"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <ul className="flex max-h-80 flex-col divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
        {shown.map((recipe) => {
          const amount = picked.get(recipe.id)
          const unit = recipe.servings ? 'servings' : 'batches'
          const invalid = errors.has(recipe.id)
          return (
            <li key={recipe.id} className="flex items-center gap-3 px-3 py-2">
              <label className="flex flex-1 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={amount !== undefined}
                  onChange={(e) => toggle(recipe, e.target.checked)}
                />
                {recipe.title}
              </label>
              {amount !== undefined && (
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Input
                    className="h-8 w-20"
                    inputMode="decimal"
                    aria-label={`${recipe.title} ${unit}`}
                    aria-invalid={invalid}
                    value={amount}
                    onChange={(e) => onChange(new Map(picked).set(recipe.id, e.target.value))}
                  />
                  {unit}
                </label>
              )}
            </li>
          )
        })}
        {shown.length === 0 && (
          <li className="px-3 py-2 text-sm text-muted-foreground">No recipes match “{filter}”.</li>
        )}
      </ul>
      {errors.size > 0 && (
        <p className="text-sm text-red-600">Use an amount like 2, 1/2 or 1 1/2 for each recipe.</p>
      )}
    </fieldset>
  )
}
