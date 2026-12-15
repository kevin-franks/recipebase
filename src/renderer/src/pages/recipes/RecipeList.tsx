import { BookOpen, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { RecipeSummary } from '@shared/recipe'
import { EmptyState } from '@renderer/components/EmptyState'
import { Button } from '@renderer/components/ui/button'
import { RecipeGrid } from '@renderer/components/RecipeCard'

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
      <RecipeGrid recipes={recipes} onOpen={onOpen} label="Recipes" />
    </div>
  )
}
