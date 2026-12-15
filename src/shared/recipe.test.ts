import { RecipeIdSchema, RecipeInputSchema } from './recipe'

describe('RecipeInputSchema', () => {
  it('fills defaults and turns blank text into null', () => {
    expect(RecipeInputSchema.parse({ title: 'Toast', description: '  ', source: 'Mum' })).toEqual({
      title: 'Toast',
      description: null,
      servings: null,
      prepMinutes: null,
      cookMinutes: null,
      instructions: null,
      source: 'Mum',
      ingredients: []
    })
  })

  it('rejects out-of-range numbers and oversized text', () => {
    expect(RecipeInputSchema.safeParse({ title: 'x', servings: 1.5 }).success).toBe(false)
    expect(RecipeInputSchema.safeParse({ title: 'x', cookMinutes: 10_001 }).success).toBe(false)
    expect(RecipeInputSchema.safeParse({ title: 'x'.repeat(201) }).success).toBe(false)
    expect(
      RecipeInputSchema.safeParse({ title: 'x', ingredients: [{ name: 'a', quantity: 0 }] }).success
    ).toBe(false)
  })
})

describe('RecipeIdSchema', () => {
  it('accepts positive whole numbers only', () => {
    expect(RecipeIdSchema.safeParse(1).success).toBe(true)
    expect(RecipeIdSchema.safeParse(0).success).toBe(false)
    expect(RecipeIdSchema.safeParse('1').success).toBe(false)
  })
})
