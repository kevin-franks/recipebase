import { useEffect, useState } from 'react'
import type { RecipeSummary } from '@shared/recipe'
import type { ExportResult } from '@shared/sharing'
import { Button } from '@renderer/components/ui/button'

interface ExportRecipesProps {
  onDone: (message: string | null) => void
}

/** "Saved 3 recipes to /Users/kevin/Recipes" */
export function exportMessage(result: ExportResult): string | null {
  if (result.status === 'canceled') return null
  return result.count === 1
    ? `Saved the recipe to ${result.location}`
    : `Saved ${result.count} recipes to ${result.location}`
}

/** Picks recipes to save as markdown files, one file each. */
export function ExportRecipes({ onDone }: ExportRecipesProps) {
  const [recipes, setRecipes] = useState<RecipeSummary[] | null | 'error'>(null)
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [problem, setProblem] = useState<string | null>(null)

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

  if (recipes === null) return <p className="text-sm text-muted-foreground">Loading recipes…</p>
  if (recipes === 'error') {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        Your recipes could not be loaded.
      </p>
    )
  }

  const all = recipes.length > 0 && picked.size === recipes.length

  async function save() {
    setProblem(null)
    try {
      const result = await window.api.sharing.export([...picked])
      if (result.status === 'saved') onDone(exportMessage(result))
    } catch {
      setProblem('The recipes could not be saved. Please try again.')
    }
  }

  function toggle(id: number, on: boolean) {
    const next = new Set(picked)
    if (on) next.add(id)
    else next.delete(id)
    setPicked(next)
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">Export recipes</h2>
        <p className="text-sm text-muted-foreground">
          Each recipe is saved as its own markdown file, with any recipes it includes, ready to
          share or open in any text editor.
        </p>
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">Recipes to export</legend>
        <label className="flex items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={all}
            onChange={(e) => setPicked(new Set(e.target.checked ? recipes.map((r) => r.id) : []))}
          />
          All recipes
        </label>
        <ul className="flex max-h-96 flex-col divide-y divide-border overflow-y-auto rounded-lg border border-border bg-card">
          {recipes.map((recipe) => (
            <li key={recipe.id} className="px-3 py-2">
              <label className="flex items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={picked.has(recipe.id)}
                  onChange={(e) => toggle(recipe.id, e.target.checked)}
                />
                {recipe.title}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      {problem && (
        <p role="alert" className="text-sm text-red-600">
          {problem}
        </p>
      )}
      <div className="flex gap-2">
        <Button onClick={save} disabled={picked.size === 0}>
          {picked.size === 1 ? 'Export 1 recipe' : `Export ${picked.size} recipes`}
        </Button>
        <Button variant="outline" onClick={() => onDone(null)}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
