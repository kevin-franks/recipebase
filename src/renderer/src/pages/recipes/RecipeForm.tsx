import { Plus, X } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent } from 'react'
import type { Recipe } from '@shared/recipe'
import { Button } from '@renderer/components/ui/button'
import { Input, Label, Textarea } from '@renderer/components/ui/input'
import { TagInput } from '@renderer/components/TagInput'
import {
  emptyIngredient,
  fromFormValues,
  isFilled,
  toFormValues,
  type IngredientFields,
  type RecipeFormErrors,
  type RecipeFormValues
} from '@renderer/lib/recipe-form'

interface RecipeFormProps {
  recipe: Recipe | null
  onSaved: (recipe: Recipe) => void
  onCancel: () => void
}

type TextField = Exclude<keyof RecipeFormValues, 'ingredients' | 'tags'>

export function RecipeForm({ recipe, onSaved, onCancel }: RecipeFormProps) {
  const [values, setValues] = useState(() => toFormValues(recipe))
  const [errors, setErrors] = useState<RecipeFormErrors>({})
  const [saveFailed, setSaveFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([])
  const id = useId()

  useEffect(() => {
    let active = true
    window.api.tags
      .list()
      .then((tags) => active && setTagSuggestions(tags.map((t) => t.name)))
      // Suggestions are a convenience; the form works without them.
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const set = (field: TextField, value: string) => setValues((v) => ({ ...v, [field]: value }))
  const setIngredient = (key: string, field: keyof IngredientFields, value: string) =>
    setValues((v) => ({
      ...v,
      ingredients: v.ingredients.map((i) => (i.key === key ? { ...i, [field]: value } : i))
    }))
  const addIngredient = () =>
    setValues((v) => ({ ...v, ingredients: [...v.ingredients, emptyIngredient()] }))
  const removeIngredient = (key: string) =>
    setValues((v) => ({ ...v, ingredients: v.ingredients.filter((i) => i.key !== key) }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    const result = fromFormValues(values)
    if (!result.ok) {
      setErrors(result.errors)
      return
    }
    setErrors({})
    setSaving(true)
    setSaveFailed(false)
    try {
      const saved = recipe
        ? await window.api.recipes.update(recipe.id, result.input)
        : await window.api.recipes.create(result.input)
      onSaved(saved)
    } catch {
      setSaveFailed(true)
      setSaving(false)
    }
  }

  const field = (
    name: TextField,
    label: string,
    props: { type?: string; placeholder?: string } = {}
  ) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-${name}`}>{label}</Label>
      <Input
        id={`${id}-${name}`}
        value={values[name]}
        onChange={(e) => set(name, e.target.value)}
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={errors[name] ? `${id}-${name}-error` : undefined}
        inputMode={props.type === 'number' ? 'numeric' : undefined}
        placeholder={props.placeholder}
      />
      {errors[name] && (
        <p id={`${id}-${name}-error`} className="text-xs text-red-600">
          {errors[name]}
        </p>
      )}
    </div>
  )

  // Ingredient errors are keyed by position among filled rows, since blank rows are dropped on save.
  const filledIndex = new Map(
    values.ingredients.filter(isFilled).map((ingredient, index) => [ingredient.key, index])
  )

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex max-w-3xl flex-col gap-6"
      aria-label="Recipe"
    >
      <h2 className="text-xl font-semibold">{recipe ? `Edit ${recipe.title}` : 'New recipe'}</h2>

      {field('title', 'Title', { placeholder: 'Weeknight lasagne' })}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-description`}>Description</Label>
        <Textarea
          id={`${id}-description`}
          className="min-h-16"
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-tags`}>Tags</Label>
        <TagInput
          id={`${id}-tags`}
          value={values.tags}
          onChange={(tags) => setValues((v) => ({ ...v, tags }))}
          suggestions={tagSuggestions}
          invalid={Boolean(errors.tags)}
          describedBy={errors.tags ? `${id}-tags-error` : `${id}-tags-hint`}
        />
        {errors.tags ? (
          <p id={`${id}-tags-error`} className="text-xs text-red-600">
            {errors.tags}
          </p>
        ) : (
          <p id={`${id}-tags-hint`} className="text-xs text-muted-foreground">
            Press Enter or comma to add a tag.
          </p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4">
        {field('servings', 'Servings', { type: 'number' })}
        {field('prepMinutes', 'Prep (minutes)', { type: 'number' })}
        {field('cookMinutes', 'Cook (minutes)', { type: 'number' })}
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">Ingredients</legend>
        {values.ingredients.map((ingredient, row) => {
          const index = filledIndex.get(ingredient.key)
          const quantityError =
            index === undefined ? undefined : errors[`ingredients.${index}.quantity`]
          const nameError = index === undefined ? undefined : errors[`ingredients.${index}.name`]
          const n = row + 1
          return (
            <div key={ingredient.key} className="flex flex-col gap-1">
              <div className="grid grid-cols-[6rem_6rem_1fr_1fr_auto] gap-2">
                <Input
                  aria-label={`Ingredient ${n} quantity`}
                  placeholder={row === 0 ? '1 1/2' : undefined}
                  value={ingredient.quantity}
                  aria-invalid={quantityError ? true : undefined}
                  onChange={(e) => setIngredient(ingredient.key, 'quantity', e.target.value)}
                />
                <Input
                  aria-label={`Ingredient ${n} unit`}
                  placeholder={row === 0 ? 'cup' : undefined}
                  value={ingredient.unit}
                  onChange={(e) => setIngredient(ingredient.key, 'unit', e.target.value)}
                />
                <Input
                  aria-label={`Ingredient ${n} name`}
                  placeholder={row === 0 ? 'flour' : undefined}
                  value={ingredient.name}
                  aria-invalid={nameError ? true : undefined}
                  onChange={(e) => setIngredient(ingredient.key, 'name', e.target.value)}
                />
                <Input
                  aria-label={`Ingredient ${n} note`}
                  placeholder={row === 0 ? 'sifted' : undefined}
                  value={ingredient.note}
                  onChange={(e) => setIngredient(ingredient.key, 'note', e.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ingredient ${n}`}
                  onClick={() => removeIngredient(ingredient.key)}
                >
                  <X className="size-4" aria-hidden />
                </Button>
              </div>
              {(quantityError || nameError) && (
                <p className="text-xs text-red-600">
                  {[quantityError, nameError].filter(Boolean).join('. ')}
                </p>
              )}
            </div>
          )
        })}
        <Button type="button" variant="outline" className="self-start" onClick={addIngredient}>
          <Plus className="size-4" aria-hidden />
          Add ingredient
        </Button>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-instructions`}>Instructions</Label>
        <Textarea
          id={`${id}-instructions`}
          className="min-h-40"
          value={values.instructions}
          onChange={(e) => set('instructions', e.target.value)}
        />
      </div>

      {field('source', 'Source', { placeholder: 'Cookbook, website or person' })}

      {saveFailed && (
        <p role="alert" className="text-sm text-red-600">
          The recipe could not be saved. Please try again.
        </p>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save recipe'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
