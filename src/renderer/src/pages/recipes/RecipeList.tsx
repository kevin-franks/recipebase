import { BookOpen, Clock, Plus, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { RecipeSummary } from '@shared/recipe'
import { EmptyState } from '@renderer/components/EmptyState'
import { Button } from '@renderer/components/ui/button'
import { formatMinutes } from '@renderer/lib/format'

interface RecipeListProps {
  onOpen: (id: number) => void
  onAdd: () => void
}

export function RecipeList({ onOpen, onAdd }: RecipeListProps) {
  const [recipes, setRecipes] = useState<RecipeSummary[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    window.api.recipes
      .list()
      .then((list) => active && setRecipes(list))
      .catch(() => active && setError(true))
    return () => {
      active = false
    }
  }, [])

  if (error) {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        Your recipes could not be loaded.
      </p>
    )
  }
  if (recipes === null) return <p className="text-sm text-muted-foreground">Loading recipes…</p>

  const addButton = (
    <Button onClick={onAdd}>
      <Plus className="size-4" aria-hidden />
      Add recipe
    </Button>
  )

  if (recipes.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="No recipes yet"
        description="Your recipes are saved on this computer and work without an internet connection."
        action={addButton}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {recipes.length} {recipes.length === 1 ? 'recipe' : 'recipes'}
        </p>
        {addButton}
      </div>
      <ul
        className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4"
        aria-label="Recipes"
      >
        {recipes.map((recipe) => {
          const time = formatMinutes(recipe.totalMinutes)
          return (
            <li key={recipe.id}>
              <button
                type="button"
                onClick={() => onOpen(recipe.id)}
                className="flex h-full w-full flex-col gap-2 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="font-semibold">{recipe.title}</span>
                {recipe.description && (
                  <span className="line-clamp-2 text-sm text-muted-foreground">
                    {recipe.description}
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
                    {recipe.ingredientCount}{' '}
                    {recipe.ingredientCount === 1 ? 'ingredient' : 'ingredients'}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
