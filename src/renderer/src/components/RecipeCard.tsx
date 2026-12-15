import { Clock, Users } from 'lucide-react'
import type { RecipeSummary } from '@shared/recipe'
import { formatMinutes } from '@renderer/lib/format'
import { chipClass } from './TagChips'

export function RecipeCard({
  recipe,
  onOpen
}: {
  recipe: RecipeSummary
  onOpen: (id: number) => void
}) {
  const time = formatMinutes(recipe.totalMinutes)
  return (
    <button
      type="button"
      onClick={() => onOpen(recipe.id)}
      className="flex h-full w-full flex-col gap-2 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="font-semibold">{recipe.title}</span>
      {recipe.description && (
        <span className="line-clamp-2 text-sm text-muted-foreground">{recipe.description}</span>
      )}
      {recipe.includes.length > 0 && (
        <span className="text-xs text-muted-foreground">Includes {recipe.includes.join(', ')}</span>
      )}
      {recipe.tags.length > 0 && (
        <span className="flex flex-wrap gap-1">
          {recipe.tags.map((tag) => (
            <span key={tag} className={chipClass}>
              {tag}
            </span>
          ))}
        </span>
      )}
      <span className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-2 text-xs text-muted-foreground">
        {time && (
          <span className="flex items-center gap-1">
            <Clock className="size-3.5" aria-hidden />
            {time}
          </span>
        )}
        {recipe.servings !== null && (
          <span className="flex items-center gap-1">
            <Users className="size-3.5" aria-hidden />
            Serves {recipe.servings}
          </span>
        )}
        <span>
          {recipe.ingredientCount} {recipe.ingredientCount === 1 ? 'ingredient' : 'ingredients'}
        </span>
      </span>
    </button>
  )
}

export function RecipeGrid({
  recipes,
  onOpen,
  label
}: {
  recipes: RecipeSummary[]
  onOpen: (id: number) => void
  label: string
}) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4" aria-label={label}>
      {recipes.map((recipe) => (
        <li key={recipe.id}>
          <RecipeCard recipe={recipe} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  )
}
