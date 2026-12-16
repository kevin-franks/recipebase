import { ArrowLeft, FileDown, Pencil, ShoppingBasket, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Ingredient, Recipe, RecipeRef } from '@shared/recipe'
import { formatQuantity } from '@shared/quantity'
import { convertAmount } from '@shared/units'
import { useUnits } from '@renderer/hooks/useUnits'
import { Button } from '@renderer/components/ui/button'
import { ConfirmDialog } from '@renderer/components/ui/dialog'
import { formatMinutes } from '@renderer/lib/format'
import { TagChips } from '@renderer/components/TagChips'
import { exportMessage } from './ExportRecipes'

interface RecipeDetailProps {
  id: number
  onBack: () => void
  onEdit: (recipe: Recipe) => void
  onDeleted: () => void
  onTagSelect?: (tag: string) => void
  /** Opens another recipe, such as one this recipe includes. */
  onOpen: (id: number) => void
  /** Starts a shopping list with this recipe. */
  onShop?: (id: number) => void
}

type State =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error' }
  | { status: 'ready'; recipe: Recipe }

export function RecipeDetail({
  id,
  onBack,
  onEdit,
  onDeleted,
  onTagSelect,
  onOpen,
  onShop
}: RecipeDetailProps) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [confirming, setConfirming] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)
  const [blockedBy, setBlockedBy] = useState<RecipeRef[] | null>(null)
  const [exported, setExported] = useState<{ ok: boolean; message: string } | null>(null)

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

  const blockers = blockedBy ?? (recipe.usedIn.length > 0 ? recipe.usedIn : null)
  const sectioned = recipe.sections.length > 1
  const withInstructions = recipe.sections.filter((section) => section.instructions)

  async function exportRecipe() {
    setExported(null)
    try {
      const message = exportMessage(await window.api.sharing.export([recipe.id]))
      if (message) setExported({ ok: true, message })
    } catch {
      setExported({ ok: false, message: 'The recipe could not be exported. Please try again.' })
    }
  }

  async function confirmDelete() {
    try {
      const result = await window.api.recipes.delete(recipe.id)
      if (!result.deleted && result.usedIn.length > 0) {
        setBlockedBy(result.usedIn)
        return
      }
      setConfirming(false)
      onDeleted()
    } catch {
      setDeleteFailed(true)
    }
  }

  const recipeLinks = (label: string, items: { id: number; text: string }[]) =>
    items.length > 0 && (
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="text-muted-foreground">{label}</span>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onOpen(item.id)}
            className="rounded font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {item.text}
          </button>
        ))}
      </p>
    )

  return (
    <article className="flex max-w-3xl flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        {back}
        <div className="flex gap-2">
          {onShop && (
            <Button variant="outline" onClick={() => onShop(recipe.id)}>
              <ShoppingBasket className="size-4" aria-hidden />
              Shopping list
            </Button>
          )}
          <Button variant="outline" onClick={exportRecipe}>
            <FileDown className="size-4" aria-hidden />
            Export
          </Button>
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

      {exported && (
        <p
          role={exported.ok ? 'status' : 'alert'}
          className={exported.ok ? 'text-sm text-muted-foreground' : 'text-sm text-red-600'}
        >
          {exported.message}
        </p>
      )}

      <header className="flex flex-col gap-2">
        <h2 className="text-3xl font-semibold tracking-tight">{recipe.title}</h2>
        {meta.length > 0 && <p className="text-sm text-muted-foreground">{meta.join(' · ')}</p>}
        {recipe.description && <p className="text-base">{recipe.description}</p>}
        <TagChips tags={recipe.tags} onSelect={onTagSelect} className="pt-1" />
        {recipeLinks(
          'Includes',
          recipe.components.map((c) => ({ id: c.recipeId, text: `${c.title}${times(c.amount)}` }))
        )}
        {recipeLinks(
          'Used in',
          recipe.usedIn.map((r) => ({ id: r.id, text: r.title }))
        )}
      </header>

      <section
        aria-labelledby="ingredients-heading"
        className="rounded-lg border border-border bg-card p-6"
      >
        <h3 id="ingredients-heading" className="mb-3 text-lg font-semibold">
          Ingredients
        </h3>
        {recipe.sections.every((section) => section.ingredients.length === 0) ? (
          <p className="text-sm text-muted-foreground">No ingredients listed.</p>
        ) : sectioned ? (
          <div className="flex flex-col gap-5">
            {recipe.sections.map((section, index) => (
              <div key={`${section.recipeId}-${index}`}>
                <SectionHeading title={section.title} amount={section.amount} />
                {section.ingredients.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No ingredients listed.</p>
                ) : (
                  <IngredientList ingredients={section.ingredients} />
                )}
              </div>
            ))}
          </div>
        ) : (
          <IngredientList ingredients={recipe.ingredients} />
        )}
      </section>

      {withInstructions.length > 0 && (
        <section aria-labelledby="instructions-heading">
          <h3 id="instructions-heading" className="mb-3 text-lg font-semibold">
            Instructions
          </h3>
          {sectioned ? (
            <ol className="flex flex-col gap-5">
              {withInstructions.map((section, index) => (
                <li key={`${section.recipeId}-${index}`}>
                  <SectionHeading title={section.title} amount={section.amount} />
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">
                    {section.instructions}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{recipe.instructions}</p>
          )}
        </section>
      )}

      {recipe.source && <p className="text-sm text-muted-foreground">Source: {recipe.source}</p>}

      <ConfirmDialog
        open={confirming}
        onOpenChange={(open) => {
          setConfirming(open)
          setDeleteFailed(false)
          setBlockedBy(null)
        }}
        title={blockers ? 'This recipe is used in other recipes' : 'Delete this recipe?'}
        description={
          blockers
            ? `"${recipe.title}" is included in ${listTitles(blockers.map((b) => b.title))}. Remove it from ${blockers.length === 1 ? 'that recipe' : 'those recipes'} before deleting it.`
            : deleteFailed
              ? 'The recipe could not be deleted. Please try again.'
              : `"${recipe.title}" will be removed from this computer. This cannot be undone.`
        }
      >
        {blockers ? (
          <Button onClick={() => setConfirming(false)}>OK</Button>
        ) : (
          <>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete recipe
            </Button>
          </>
        )}
      </ConfirmDialog>
    </article>
  )
}

function amountText({ quantity, unit }: { quantity: number | null; unit: string | null }) {
  return [formatQuantity(quantity), unit].filter(Boolean).join(' ')
}

/** " ×2" for an amount other than 1, so "Pie crust ×2". */
function times(amount: number): string {
  return amount === 1 ? '' : ` ×${formatQuantity(amount)}`
}

/** "A", "A and B", "A, B and C". */
export function listTitles(titles: string[]): string {
  if (titles.length <= 1) return titles.join('')
  return `${titles.slice(0, -1).join(', ')} and ${titles.at(-1)}`
}

function SectionHeading({ title, amount }: { title: string; amount: number }) {
  return (
    <h4 className="mb-2 text-sm font-semibold">
      {title}
      {amount !== 1 && (
        <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
          ×{formatQuantity(amount)}
        </span>
      )}
    </h4>
  )
}

function IngredientList({ ingredients }: { ingredients: Ingredient[] }) {
  const { units } = useUnits()
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {ingredients.map((ingredient) => (
        <li key={ingredient.id} className="flex gap-2">
          <span className="min-w-20 font-medium tabular-nums">
            {amountText(convertAmount(ingredient.quantity, ingredient.unit, units))}
          </span>
          <span>
            {ingredient.name}
            {ingredient.note && <span className="text-muted-foreground">, {ingredient.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}
