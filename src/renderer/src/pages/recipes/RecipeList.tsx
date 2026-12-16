import { BookOpen, FileDown, FileUp, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { RecipeSummary } from '@shared/recipe'
import { EmptyState } from '@renderer/components/EmptyState'
import { Button } from '@renderer/components/ui/button'
import { RecipeGrid } from '@renderer/components/RecipeCard'

interface RecipeListProps {
  onOpen: (id: number) => void
  onAdd: () => void
  onImport: () => void
  onExport: () => void
  /** A message about what just happened, such as an import. */
  notice?: string | null
}

export function RecipeList({ onOpen, onAdd, onImport, onExport, notice }: RecipeListProps) {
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
  const importButton = (
    <Button variant="outline" onClick={onImport}>
      <FileUp className="size-4" aria-hidden />
      Import
    </Button>
  )
  const noticeLine = notice && (
    <p role="status" className="rounded-lg bg-accent px-4 py-3 text-sm text-accent-foreground">
      {notice}
    </p>
  )

  if (recipes.length === 0) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        {noticeLine}
        <EmptyState
          icon={BookOpen}
          title="No recipes yet"
          description="Your recipes are saved on this computer and work without an internet connection. Add one, or import markdown recipe files."
          action={
            <div className="flex gap-2">
              {addButton}
              {importButton}
            </div>
          }
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {noticeLine}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {recipes.length} {recipes.length === 1 ? 'recipe' : 'recipes'}
        </p>
        <div className="flex gap-2">
          {importButton}
          <Button variant="outline" onClick={onExport}>
            <FileDown className="size-4" aria-hidden />
            Export
          </Button>
          {addButton}
        </div>
      </div>
      <RecipeGrid recipes={recipes} onOpen={onOpen} label="Recipes" />
    </div>
  )
}
