import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Recipe } from '@shared/recipe'
import { formatQuantity } from '@shared/quantity'
import { Button } from '@renderer/components/ui/button'
import { ConfirmDialog } from '@renderer/components/ui/dialog'
import { formatMinutes } from '@renderer/lib/format'
import { TagChips } from '@renderer/components/TagChips'

interface RecipeDetailProps {
  id: number
  onBack: () => void
  onEdit: (recipe: Recipe) => void
  onDeleted: () => void
  onTagSelect?: (tag: string) => void
}

type State =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error' }
  | { status: 'ready'; recipe: Recipe }

export function RecipeDetail({ id, onBack, onEdit, onDeleted, onTagSelect }: RecipeDetailProps) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [confirming, setConfirming] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)

  useEffect(() => {
    let active = true
    window.api.recipes
      .get(id)
      .then(
        (recipe) => active && setState(recipe ? { status: 'ready', recipe } : { status: 'missing' })
      )
      .catch(() => active && setState({ status: 'error' }))
    return () => {
      active = false
    }
  }, [id])

  const back = (
    <Button variant="ghost" className="self-start" onClick={onBack}>
      <ArrowLeft className="size-4" aria-hidden />
      All recipes
    </Button>
  )

  if (state.status === 'loading')
    return <p className="text-sm text-muted-foreground">Loading recipe…</p>
  if (state.status !== 'ready') {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <p role="alert" className="text-sm text-muted-foreground">
          {state.status === 'missing'
            ? 'This recipe no longer exists.'
            : 'This recipe could not be loaded.'}
        </p>
      </div>
    )
  }

  const { recipe } = state
  const meta = [
    recipe.servings !== null && `Serves ${recipe.servings}`,
    recipe.prepMinutes !== null && `Prep ${formatMinutes(recipe.prepMinutes)}`,
    recipe.cookMinutes !== null && `Cook ${formatMinutes(recipe.cookMinutes)}`
  ].filter(Boolean)

  async function confirmDelete() {
    try {
      await window.api.recipes.delete(recipe.id)
      setConfirming(false)
      onDeleted()
    } catch {
      setDeleteFailed(true)
    }
  }

  return (
    <article className="flex max-w-3xl flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        {back}
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => onEdit(recipe)}>
            <Pencil className="size-4" aria-hidden />
            Edit
          </Button>
          <Button variant="outline" onClick={() => setConfirming(true)}>
            <Trash2 className="size-4" aria-hidden />
            Delete
          </Button>
        </div>
      </div>

      <header className="flex flex-col gap-2">
        <h2 className="text-3xl font-semibold tracking-tight">{recipe.title}</h2>
        {meta.length > 0 && <p className="text-sm text-muted-foreground">{meta.join(' · ')}</p>}
        {recipe.description && <p className="text-base">{recipe.description}</p>}
        <TagChips tags={recipe.tags} onSelect={onTagSelect} className="pt-1" />
      </header>

      <section
        aria-labelledby="ingredients-heading"
        className="rounded-lg border border-border bg-card p-6"
      >
        <h3 id="ingredients-heading" className="mb-3 text-lg font-semibold">
          Ingredients
        </h3>
        {recipe.ingredients.length === 0 ? (
          <p className="text-sm text-muted-foreground">No ingredients listed.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {recipe.ingredients.map((ingredient) => (
              <li key={ingredient.id} className="flex gap-2">
                <span className="min-w-20 font-medium tabular-nums">
                  {[formatQuantity(ingredient.quantity), ingredient.unit].filter(Boolean).join(' ')}
                </span>
                <span>
                  {ingredient.name}
                  {ingredient.note && (
                    <span className="text-muted-foreground">, {ingredient.note}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {recipe.instructions && (
        <section aria-labelledby="instructions-heading">
          <h3 id="instructions-heading" className="mb-3 text-lg font-semibold">
            Instructions
          </h3>
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{recipe.instructions}</p>
        </section>
      )}

      {recipe.source && <p className="text-sm text-muted-foreground">Source: {recipe.source}</p>}

      <ConfirmDialog
        open={confirming}
        onOpenChange={(open) => {
          setConfirming(open)
          setDeleteFailed(false)
        }}
        title="Delete this recipe?"
        description={
          deleteFailed
            ? 'The recipe could not be deleted. Please try again.'
            : `"${recipe.title}" will be removed from this computer. This cannot be undone.`
        }
      >
        <Button variant="outline" onClick={() => setConfirming(false)}>
          Cancel
        </Button>
        <Button variant="destructive" onClick={confirmDelete}>
          Delete recipe
        </Button>
      </ConfirmDialog>
    </article>
  )
}
