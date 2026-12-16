import { useId, useState, type FormEvent } from 'react'
import { userErrorMessage } from '@shared/recipe'
import type { ShoppingList } from '@shared/shopping'
import { Button } from '@renderer/components/ui/button'
import { Input, Label } from '@renderer/components/ui/input'
import { pickedToInput, RecipePicker, useRecipeOptions, type Picked } from './RecipePicker'

/** "Shopping for Dec 16" */
export function defaultListName(now = new Date()): string {
  return `Shopping for ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
}

type ListFormProps = {
  onSaved: (list: ShoppingList) => void
  onCancel: () => void
} & ({ mode: 'new'; initialRecipeId?: number } | { mode: 'add'; list: ShoppingList })

/** Makes a new list from picked recipes, or adds picked recipes to an existing list. */
export function ListForm(props: ListFormProps) {
  const recipes = useRecipeOptions()
  const [name, setName] = useState(() => (props.mode === 'new' ? defaultListName() : ''))
  const [picked, setPicked] = useState<Picked>(new Map())
  const [errors, setErrors] = useState<Set<number>>(new Set())
  const [nameError, setNameError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [preselected, setPreselected] = useState(false)
  const nameId = useId()

  // Pick the recipe the list was started from, once the recipes have loaded.
  if (props.mode === 'new' && props.initialRecipeId && Array.isArray(recipes) && !preselected) {
    const recipe = recipes.find((r) => r.id === props.initialRecipeId)
    setPreselected(true)
    if (recipe) setPicked(new Map([[recipe.id, String(recipe.servings ?? 1)]]))
  }

  if (recipes === null) return <p className="text-sm text-muted-foreground">Loading recipes…</p>
  if (recipes === 'error') {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        Your recipes could not be loaded.
      </p>
    )
  }

  const options = recipes

  async function submit(event: FormEvent) {
    event.preventDefault()
    const result = pickedToInput(picked, options)
    setErrors(result.ok ? new Set() : result.errors)
    const missingName = props.mode === 'new' && name.trim() === ''
    setNameError(missingName ? 'Give the list a name' : null)
    if (!result.ok || missingName) return
    if (props.mode === 'add' && result.recipes.length === 0) {
      setSaveError('Pick at least one recipe to add.')
      return
    }

    setSaving(true)
    setSaveError(null)
    try {
      const list =
        props.mode === 'new'
          ? await window.api.shopping.create({ name, recipes: result.recipes })
          : await window.api.shopping.addRecipes(props.list.id, result.recipes)
      onSaved(list)
    } catch (error) {
      setSaveError(userErrorMessage(error) ?? 'The list could not be saved. Please try again.')
      setSaving(false)
    }
  }
  const { onSaved, onCancel } = props

  return (
    <form onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-6">
      <h2 className="text-xl font-semibold">
        {props.mode === 'new' ? 'New shopping list' : `Add recipes to ${props.list.name}`}
      </h2>
      {props.mode === 'new' && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={nameId}>List name</Label>
          <Input
            id={nameId}
            value={name}
            aria-invalid={nameError !== null}
            aria-describedby={nameError ? `${nameId}-error` : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {nameError && (
            <p id={`${nameId}-error`} className="text-sm text-red-600">
              {nameError}
            </p>
          )}
        </div>
      )}
      <RecipePicker recipes={options} picked={picked} onChange={setPicked} errors={errors} />
      {saveError && (
        <p role="alert" className="text-sm text-red-600">
          {saveError}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {props.mode === 'new' ? 'Create list' : 'Add to list'}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
