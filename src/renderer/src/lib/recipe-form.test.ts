import type { Recipe } from '@shared/recipe'
import {
  emptyComponent,
  emptyIngredient,
  fromFormValues,
  toFormValues,
  type RecipeFormValues
} from './recipe-form'

const recipe: Recipe = {
  id: 7,
  title: 'Pancakes',
  description: null,
  servings: 4,
  prepMinutes: null,
  cookMinutes: 15,
  instructions: 'Mix and cook.',
  source: null,
  tags: ['breakfast', 'quick'],
  ingredients: [
    { id: 1, quantity: 1.5, unit: 'cup', name: 'flour', note: null },
    { id: 2, quantity: null, unit: null, name: 'salt', note: 'a pinch' }
  ],
  components: [{ recipeId: 3, title: 'Syrup', amount: 0.5 }],
  usedIn: [],
  sections: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z'
}

const blank = (): RecipeFormValues => ({ ...toFormValues(null), title: 'Toast' })

describe('toFormValues', () => {
  it('starts a new recipe with one empty ingredient row', () => {
    const values = toFormValues(null)
    expect(values.title).toBe('')
    expect(values.ingredients).toHaveLength(1)
    expect(values.ingredients[0]).toMatchObject({ quantity: '', unit: '', name: '', note: '' })
    expect(values.components).toEqual([])
  })

  it('fills the form from a saved recipe', () => {
    const values = toFormValues(recipe)
    expect(values).toMatchObject({
      title: 'Pancakes',
      description: '',
      servings: '4',
      prepMinutes: '',
      cookMinutes: '15'
    })
    expect(values.ingredients.map(({ key: _key, ...rest }) => rest)).toEqual([
      { quantity: '1 1/2', unit: 'cup', name: 'flour', note: '' },
      { quantity: '', unit: '', name: 'salt', note: 'a pinch' }
    ])
  })

  it('fills included recipes with their amounts', () => {
    expect(toFormValues(recipe).components.map(({ key: _key, ...rest }) => rest)).toEqual([
      { recipeId: '3', amount: '1/2' }
    ])
  })

  it('gives every ingredient row a unique key', () => {
    expect(emptyIngredient().key).not.toBe(emptyIngredient().key)
  })

  it('round-trips a saved recipe', () => {
    const result = fromFormValues(toFormValues(recipe))
    expect(result).toEqual({
      ok: true,
      input: expect.objectContaining({
        title: 'Pancakes',
        servings: 4,
        cookMinutes: 15,
        prepMinutes: null,
        ingredients: [
          { quantity: 1.5, unit: 'cup', name: 'flour', note: '' },
          { quantity: null, unit: '', name: 'salt', note: 'a pinch' }
        ]
      })
    })
  })
})

describe('fromFormValues', () => {
  it('drops blank ingredient rows', () => {
    const result = fromFormValues(blank())
    expect(result.ok && result.input.ingredients).toEqual([])
  })

  it('requires a title', () => {
    expect(fromFormValues({ ...blank(), title: '  ' })).toEqual({
      ok: false,
      errors: { title: 'Title is required' }
    })
  })

  it('requires whole numbers for servings and times', () => {
    const result = fromFormValues({
      ...blank(),
      servings: 'four',
      prepMinutes: '1.5',
      cookMinutes: '-3'
    })
    expect(result).toEqual({
      ok: false,
      errors: {
        servings: 'Enter a whole number',
        prepMinutes: 'Enter a whole number',
        cookMinutes: 'Enter a whole number'
      }
    })
  })

  it('flags bad quantities and missing names by their position among filled rows', () => {
    const values = blank()
    values.ingredients = [
      { ...emptyIngredient(), quantity: 'lots', name: 'butter' },
      emptyIngredient(),
      { ...emptyIngredient(), quantity: '2', unit: 'cup' }
    ]
    expect(fromFormValues(values)).toEqual({
      ok: false,
      errors: {
        'ingredients.0.quantity': 'Use a number like 2, 1/2 or 1 1/2',
        'ingredients.1.name': 'Ingredient name is required'
      }
    })
  })

  it('checks each included recipe has a recipe and a sensible amount', () => {
    const values = blank()
    values.components = [
      { ...emptyComponent(), amount: '' },
      { ...emptyComponent(), recipeId: '4', amount: 'lots' },
      { ...emptyComponent(), recipeId: '5', amount: '101' },
      { ...emptyComponent(), recipeId: '6', amount: '1/2' }
    ]
    expect(fromFormValues(values)).toEqual({
      ok: false,
      errors: {
        'components.0.recipeId': 'Choose a recipe',
        'components.0.amount': 'Use an amount like 1, 2 or 1/2 (up to 100)',
        'components.1.amount': 'Use an amount like 1, 2 or 1/2 (up to 100)',
        'components.2.amount': 'Use an amount like 1, 2 or 1/2 (up to 100)'
      }
    })
  })

  it('passes included recipes through with their amounts', () => {
    const values = blank()
    values.components = [{ ...emptyComponent(), recipeId: '6', amount: '1 1/2' }]
    const result = fromFormValues(values)
    expect(result.ok && result.input.components).toEqual([{ recipeId: 6, amount: 1.5 }])
  })

  it('reports schema limits such as an overlong title', () => {
    const result = fromFormValues({ ...blank(), title: 'x'.repeat(201) })
    expect(result.ok).toBe(false)
    expect(!result.ok && result.errors.title).toMatch(/200/)
  })
})
