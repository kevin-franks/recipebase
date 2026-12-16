import {
  AddRecipesSchema,
  aisleFor,
  formatAmount,
  isTapWater,
  itemLabel,
  listToText,
  mergeEntries,
  nameKey,
  parseIngredientLine,
  recipeLabel,
  ShoppingListInputSchema,
  type ListEntry,
  type ShoppingList
} from './shopping'

const entry = (
  quantity: number | null,
  unit: string | null,
  name: string,
  source = 'Recipe'
): ListEntry => ({ quantity, unit, name, sources: [source] })

describe('nameKey', () => {
  it('ignores case, spacing, punctuation and plurals', () => {
    expect(nameKey('  Roma   Tomatoes ')).toBe('roma tomato')
    expect(nameKey('tomato')).toBe('tomato')
    expect(nameKey('Eggs!')).toBe('egg')
  })

  it('ignores words about preparation, unless nothing else is left', () => {
    expect(nameKey('cold butter')).toBe('butter')
    expect(nameKey('Large eggs, softened')).toBe('egg')
    expect(nameKey('fresh')).toBe('fresh')
  })
})

describe('isTapWater', () => {
  it('spots water that comes from the tap', () => {
    expect(isTapWater('water')).toBe(true)
    expect(isTapWater('Ice water')).toBe(true)
    expect(isTapWater('cold water')).toBe(true)
    expect(isTapWater('boiling water')).toBe(true)
    expect(isTapWater('sparkling water')).toBe(false)
    expect(isTapWater('coconut water')).toBe(false)
    expect(isTapWater('watercress')).toBe(false)
  })
})

describe('aisleFor', () => {
  it.each([
    ['apples', 'Produce'],
    ['Ground beef', 'Meat & fish'],
    ['cold butter', 'Dairy & eggs'],
    ['eggs', 'Dairy & eggs'],
    ['sourdough bread', 'Bakery'],
    ['all-purpose flour', 'Baking'],
    ['maple syrup', 'Baking'],
    ['pecans', 'Pantry'],
    ['apple cider vinegar', 'Pantry'],
    ['chicken stock', 'Pantry'],
    ['ground cinnamon', 'Spices'],
    ['black pepper', 'Spices'],
    ['red bell pepper', 'Produce'],
    ['baking soda', 'Baking'],
    ['peanut butter', 'Pantry'],
    ['garlic cloves', 'Produce'],
    ['frozen peas', 'Frozen'],
    ['ice water', 'Other'],
    ['', 'Other']
  ])('%s → %s', (name, aisle) => {
    expect(aisleFor(name)).toBe(aisle)
  })
})

describe('parseIngredientLine', () => {
  it.each([
    ['2 cups milk', { quantity: 2, unit: 'cups', name: 'milk' }],
    ['1 1/2 lb ground beef', { quantity: 1.5, unit: 'lb', name: 'ground beef' }],
    ['½ cup sugar', { quantity: 0.5, unit: 'cup', name: 'sugar' }],
    ['3 eggs', { quantity: 3, unit: null, name: 'eggs' }],
    ['2 cans of chickpeas', { quantity: 2, unit: 'cans', name: 'chickpeas' }],
    ['8 fl oz cream', { quantity: 8, unit: 'fl oz', name: 'cream' }],
    ['salt', { quantity: null, unit: null, name: 'salt' }],
    ['  paper   towels ', { quantity: null, unit: null, name: 'paper towels' }],
    ['3', { quantity: null, unit: null, name: '3' }],
    ['2 cups', { quantity: 2, unit: null, name: 'cups' }],
    ['0 apples', { quantity: null, unit: null, name: '0 apples' }],
    ['pinch of salt', { quantity: null, unit: 'pinch', name: 'salt' }],
    ['1 cup of', { quantity: 1, unit: 'cup', name: 'of' }]
  ])('reads "%s"', (text, expected) => {
    expect(parseIngredientLine(text)).toEqual(expected)
  })
})

describe('mergeEntries', () => {
  it('adds up matching ingredients from different recipes', () => {
    expect(
      mergeEntries([
        entry(6, null, 'apples', 'Apple pie'),
        entry(1, null, 'Apple', 'Crumble'),
        entry(2, null, 'eggs', 'Apple pie')
      ])
    ).toEqual([
      {
        quantity: 7,
        unit: null,
        name: 'apples',
        sources: ['Apple pie', 'Crumble'],
        aisle: 'Produce'
      },
      { quantity: 2, unit: null, name: 'eggs', sources: ['Apple pie'], aisle: 'Dairy & eggs' }
    ])
  })

  it('converts between units of the same measure and shows the clearest one', () => {
    const [butter] = mergeEntries([
      entry(0.5, 'cup', 'butter', 'Crust'),
      entry(0.5, 'cups', 'Butter', 'Crust'),
      entry(2, 'tbsp', 'butter', 'Filling')
    ])
    expect(butter).toMatchObject({ quantity: 1.125, unit: 'cup', sources: ['Crust', 'Filling'] })
  })

  it('combines US and metric amounts in the chosen system', () => {
    const entries = [entry(1, 'cup', 'milk'), entry(250, 'ml', 'milk')]
    expect(mergeEntries(entries).map((i) => itemLabel(i))).toEqual(['2 cups milk'])
    expect(mergeEntries(entries, 'metric').map((i) => itemLabel(i, 'metric'))).toEqual([
      '490 ml milk'
    ])
    expect(
      mergeEntries([entry(8, 'oz', 'cheddar')], 'metric').map((i) => itemLabel(i, 'metric'))
    ).toEqual(['227 g cheddar'])
  })

  it('keeps exact amounts that are already in the chosen system', () => {
    expect(mergeEntries([entry(2.5, 'g', 'yeast')], 'metric')).toMatchObject([
      { quantity: 2.5, unit: 'g' }
    ])
  })

  it('merges counted units by name and uses a plural spelling for more than one', () => {
    const items = mergeEntries([entry(1, 'can', 'tomatoes'), entry(2, 'cans', 'tomato')])
    expect(items).toMatchObject([{ quantity: 3, unit: 'cans', name: 'tomatoes' }])
  })

  it('merges the same ingredient prepared differently, under its plainest name', () => {
    const items = mergeEntries([
      entry(0.5, 'cup', 'cold butter'),
      entry(2, 'tbsp', 'butter'),
      entry(1, 'tbsp', 'melted butter')
    ])
    expect(items.map((i) => itemLabel(i))).toEqual(['11 tbsp butter'])
  })

  it('keeps the first spelling for one or less', () => {
    const items = mergeEntries([entry(0.5, null, 'lemon'), entry(0.5, null, 'lemons')])
    expect(items).toMatchObject([{ quantity: 1, name: 'lemon' }])
  })

  it('lists an ingredient without an amount once', () => {
    const items = mergeEntries([entry(null, null, 'salt', 'A'), entry(null, null, 'Salt', 'B')])
    expect(items).toEqual([
      { quantity: null, unit: null, name: 'salt', sources: ['A', 'B'], aisle: 'Spices' }
    ])
  })

  it('adds amounts to an item first listed without one', () => {
    const items = mergeEntries([entry(null, 'cup', 'flour'), entry(2, 'cups', 'flour')])
    expect(items).toMatchObject([{ quantity: 2, unit: 'cup', name: 'flour' }])
  })

  it('keeps the unit of a measured item without an amount', () => {
    expect(mergeEntries([entry(null, 'tbsp', 'oil')])).toMatchObject([
      { quantity: null, unit: 'tbsp', name: 'oil' }
    ])
  })

  it('orders items by aisle, then by when they were first seen', () => {
    const items = mergeEntries([
      entry(1, null, 'paper towels'),
      entry(1, 'tsp', 'salt'),
      entry(2, null, 'onions'),
      entry(1, null, 'lemon')
    ])
    expect(items.map((i) => i.name)).toEqual(['onions', 'lemon', 'salt', 'paper towels'])
  })

  it('combines items with no sources', () => {
    expect(mergeEntries([{ quantity: 1, unit: null, name: 'milk', sources: [] }])).toEqual([
      { quantity: 1, unit: null, name: 'milk', sources: [], aisle: 'Dairy & eggs' }
    ])
  })
})

describe('formatAmount', () => {
  it('writes amounts the way a cook would', () => {
    expect(formatAmount(1.5, 'cup')).toBe('1 1/2 cups')
    expect(formatAmount(1, 'cup')).toBe('1 cup')
    expect(formatAmount(null, 'cup')).toBe('cup')
    expect(formatAmount(2, 'tbsp')).toBe('2 tbsp')
    expect(formatAmount(3, null)).toBe('3')
    expect(formatAmount(null, null)).toBe('')
  })
})

describe('labels', () => {
  it('labels items and recipes', () => {
    expect(itemLabel({ quantity: 2, unit: 'cup', name: 'flour' })).toBe('2 cups flour')
    expect(itemLabel({ quantity: null, unit: null, name: 'salt' })).toBe('salt')
    expect(itemLabel({ quantity: 2, unit: 'cup', name: 'flour' }, 'metric')).toBe('480 ml flour')
    expect(recipeLabel({ title: 'Apple pie', scale: 1 })).toBe('Apple pie')
    expect(recipeLabel({ title: 'Apple pie', scale: 2 })).toBe('Apple pie ×2')
    expect(recipeLabel({ title: 'Apple pie', scale: 0.5 })).toBe('Apple pie ×1/2')
  })
})

describe('listToText', () => {
  const list: ShoppingList = {
    id: 1,
    name: 'Weekend baking',
    recipes: [
      { recipeId: 1, title: 'Apple pie', scale: 1 },
      { recipeId: null, title: 'Pecan pie', scale: 2 }
    ],
    items: [
      {
        id: 1,
        name: 'apples',
        quantity: 6,
        unit: null,
        aisle: 'Produce',
        checked: true,
        sources: []
      },
      {
        id: 2,
        name: 'flour',
        quantity: 2.5,
        unit: 'cup',
        aisle: 'Baking',
        checked: false,
        sources: []
      },
      {
        id: 3,
        name: 'salt',
        quantity: null,
        unit: null,
        aisle: 'Spices',
        checked: false,
        sources: []
      }
    ],
    createdAt: '',
    updatedAt: ''
  }

  it('writes markdown checkboxes grouped by aisle', () => {
    expect(listToText(list)).toBe(
      [
        '# Weekend baking',
        '',
        'For: Apple pie, Pecan pie ×2',
        '',
        '## Produce',
        '',
        '- [x] 6 apples',
        '',
        '## Baking',
        '',
        '- [ ] 2 1/2 cups flour',
        '',
        '## Spices',
        '',
        '- [ ] salt',
        ''
      ].join('\n')
    )
  })

  it('writes amounts in the chosen units', () => {
    expect(listToText(list, 'metric')).toContain('- [ ] 600 ml flour')
  })

  it('leaves out the recipe line for a list made by hand', () => {
    expect(listToText({ ...list, recipes: [], items: [] })).toBe('# Weekend baking\n')
  })
})

describe('schemas', () => {
  it('requires a list name and unique recipes', () => {
    expect(ShoppingListInputSchema.safeParse({ name: ' ' }).success).toBe(false)
    expect(ShoppingListInputSchema.parse({ name: ' Groceries ' })).toEqual({
      name: 'Groceries',
      recipes: []
    })
    const twice = ShoppingListInputSchema.safeParse({
      name: 'x',
      recipes: [{ recipeId: 1 }, { recipeId: 1, scale: 2 }]
    })
    expect(twice.error?.issues[0]?.message).toBe('Each recipe can only be added once')
  })

  it('defaults the scale to one batch', () => {
    expect(AddRecipesSchema.parse([{ recipeId: 3 }])).toEqual([{ recipeId: 3, scale: 1 }])
    expect(AddRecipesSchema.safeParse([]).error?.issues[0]?.message).toBe('Pick a recipe')
    expect(AddRecipesSchema.safeParse([{ recipeId: 3, scale: 0 }]).success).toBe(false)
  })
})
