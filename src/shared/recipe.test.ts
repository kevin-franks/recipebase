import {
  normalizeTag,
  RecipeIdSchema,
  RecipeInputSchema,
  RecipeSearchSchema,
  userErrorMessage
} from './recipe'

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
      ingredients: [],
      tags: [],
      components: []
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

describe('tags', () => {
  it('normalizes case and spacing', () => {
    expect(normalizeTag('  Quick   Dinner ')).toBe('quick dinner')
  })

  it("cleans, de-duplicates and limits a recipe's tags", () => {
    expect(
      RecipeInputSchema.parse({ title: 'x', tags: ['Vegan', 'vegan ', 'Quick'] }).tags
    ).toEqual(['vegan', 'quick'])
    expect(RecipeInputSchema.safeParse({ title: 'x', tags: ['  '] }).success).toBe(false)
    expect(RecipeInputSchema.safeParse({ title: 'x', tags: ['x'.repeat(41)] }).success).toBe(false)
    const many = Array.from({ length: 31 }, (_, i) => `tag ${i}`)
    expect(RecipeInputSchema.safeParse({ title: 'x', tags: many }).success).toBe(false)
  })
})

describe('RecipeSearchSchema', () => {
  it('defaults to everything, matching all tags', () => {
    expect(RecipeSearchSchema.parse({})).toEqual({ text: '', tags: [], match: 'all' })
  })

  it('normalizes tags and rejects unknown match modes', () => {
    expect(RecipeSearchSchema.parse({ tags: ['Vegan'] }).tags).toEqual(['vegan'])
    expect(RecipeSearchSchema.safeParse({ match: 'some' }).success).toBe(false)
  })
})

describe('components', () => {
  it('defaults the amount to 1 and rejects duplicates and bad amounts', () => {
    expect(
      RecipeInputSchema.parse({ title: 'Pie', components: [{ recipeId: 2 }] }).components
    ).toEqual([{ recipeId: 2, amount: 1 }])
    const dupes = RecipeInputSchema.safeParse({
      title: 'Pie',
      components: [{ recipeId: 2 }, { recipeId: 2, amount: 2 }]
    })
    expect(dupes.success).toBe(false)
    expect(dupes.error?.issues[0]?.message).toBe('Each recipe can only be included once')
    expect(
      RecipeInputSchema.safeParse({ title: 'Pie', components: [{ recipeId: 2, amount: 0 }] })
        .success
    ).toBe(false)
    expect(
      RecipeInputSchema.safeParse({ title: 'Pie', components: [{ recipeId: 0 }] }).success
    ).toBe(false)
  })
})

describe('userErrorMessage', () => {
  it('finds messages meant for the person inside IPC errors', () => {
    const ipc = new Error(
      "Error invoking remote method 'recipes:update': RecipeBaseError: A recipe can't include itself"
    )
    expect(userErrorMessage(ipc)).toBe("A recipe can't include itself")
    expect(userErrorMessage(new Error('Error invoking remote method: ZodError: [...]'))).toBeNull()
    expect(userErrorMessage('RecipeBaseError: plain text')).toBe('plain text')
  })
})
