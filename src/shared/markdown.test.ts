import {
  fileNameFor,
  MarkdownError,
  parseIngredient,
  parseRecipeMarkdown,
  recipeToMarkdown,
  type MarkdownRecipe
} from './markdown'

const recipe = (overrides: Partial<MarkdownRecipe> = {}): MarkdownRecipe => ({
  title: 'Recipe',
  description: null,
  servings: null,
  prepMinutes: null,
  cookMinutes: null,
  source: null,
  tags: [],
  ingredients: [],
  instructions: null,
  includes: [],
  ...overrides
})

const crust = recipe({
  title: 'Pie crust',
  servings: 1,
  tags: ['basics'],
  ingredients: [
    { quantity: 1.25, unit: 'cup', name: 'flour', note: null },
    { quantity: 0.5, unit: 'cup', name: 'butter', note: 'cold' },
    { quantity: null, unit: null, name: 'salt', note: null }
  ],
  instructions: 'Rub the butter into the flour.\nChill for 30 minutes.'
})

const apple = recipe({
  title: 'Apple pie',
  description: 'A classic double-crust pie.\n\nBest warm.',
  servings: 8,
  prepMinutes: 30,
  cookMinutes: 45,
  source: "Grandma's notebook",
  tags: ['dessert', 'baking'],
  ingredients: [
    { quantity: 6, unit: null, name: 'apples', note: 'peeled' },
    { quantity: 0.5, unit: 'cup', name: 'sugar', note: null }
  ],
  instructions: '1. Slice the apples.\n2. Fill the crust and bake at 200°C.',
  includes: [{ title: 'Pie crust', amount: 2 }]
})

describe('recipeToMarkdown', () => {
  it('writes front matter, ingredients, instructions and included recipes', () => {
    expect(recipeToMarkdown(apple, [crust])).toBe(
      [
        '---',
        'title: Apple pie',
        'servings: 8',
        'prep_minutes: 30',
        'cook_minutes: 45',
        'tags:',
        '  - dessert',
        '  - baking',
        'includes:',
        '  - title: Pie crust',
        '    amount: 2',
        "source: Grandma's notebook",
        'recipebase: 1',
        '---',
        '',
        '# Apple pie',
        '',
        'A classic double-crust pie.',
        '',
        'Best warm.',
        '',
        '## Ingredients',
        '',
        '- 6 apples, peeled',
        '- 1/2 cup sugar',
        '',
        '## Instructions',
        '',
        '1. Slice the apples.',
        '2. Fill the crust and bake at 200°C.',
        '',
        '## Included recipes',
        '',
        '### Pie crust',
        '',
        '- Serves: 1',
        '- Tags: basics',
        '',
        '#### Ingredients',
        '',
        '- 1 1/4 cup flour',
        '- 1/2 cup butter, cold',
        '- salt',
        '',
        '#### Instructions',
        '',
        'Rub the butter into the flour.',
        'Chill for 30 minutes.',
        ''
      ].join('\n')
    )
  })

  it('writes a bare recipe with just its title', () => {
    expect(recipeToMarkdown(recipe({ title: 'Toast' }))).toBe(
      '---\ntitle: Toast\nrecipebase: 1\n---\n\n# Toast\n'
    )
  })

  it('quotes titles that YAML would misread', () => {
    const text = recipeToMarkdown(recipe({ title: 'Soup: a love story' }))
    expect(text).toContain('title: "Soup: a love story"')
    expect(parseRecipeMarkdown(text).recipe.title).toBe('Soup: a love story')
  })
})

describe('round trip', () => {
  it('reads back exactly what it wrote', () => {
    expect(parseRecipeMarkdown(recipeToMarkdown(apple, [crust]))).toEqual({
      recipe: apple,
      included: [crust]
    })
  })

  it('keeps nested includes and every detail of included recipes', () => {
    const glaze = recipe({
      title: 'Glaze',
      prepMinutes: 5,
      cookMinutes: 2,
      source: 'Box',
      includes: [{ title: 'Syrup', amount: 0.5 }]
    })
    const syrup = recipe({
      title: 'Syrup',
      ingredients: [{ quantity: 1, unit: 'cup', name: 'sugar', note: null }]
    })
    const tart = recipe({ title: 'Tart', includes: [{ title: 'Glaze', amount: 1 }] })
    expect(parseRecipeMarkdown(recipeToMarkdown(tart, [glaze, syrup]))).toEqual({
      recipe: tart,
      included: [glaze, syrup]
    })
  })
})

describe('parseRecipeMarkdown', () => {
  it('reads a hand-written recipe without front matter', () => {
    const text = [
      '# Lemonade',
      '',
      'Sharp and cold.',
      '',
      '## Ingredients',
      '* 4 lemons',
      '+ 1/2 cup sugar, or honey',
      '1. 4 cups water',
      '- [ ] ice',
      'Not a list item',
      '-',
      '',
      '## Directions',
      '',
      'Squeeze, stir, chill.',
      '',
      '### Tip',
      'Add mint.',
      '',
      '## Notes',
      'Ignored.'
    ].join('\n')
    expect(parseRecipeMarkdown(text)).toEqual({
      recipe: recipe({
        title: 'Lemonade',
        description: 'Sharp and cold.',
        ingredients: [
          { quantity: 4, unit: null, name: 'lemons', note: null },
          { quantity: 0.5, unit: 'cup', name: 'sugar', note: 'or honey' },
          { quantity: 4, unit: 'cups', name: 'water', note: null },
          { quantity: null, unit: null, name: 'ice', note: null }
        ],
        instructions: 'Squeeze, stir, chill.\n\n### Tip\nAdd mint.'
      }),
      included: []
    })
  })

  it('takes the title from front matter when there is no heading', () => {
    const text = '---\ntitle: 42\ntags: soup, quick\nservings: four\n---\nJust soup.\n'
    expect(parseRecipeMarkdown(text).recipe).toMatchObject({
      title: '42',
      tags: ['soup', 'quick'],
      servings: null,
      description: 'Just soup.'
    })
  })

  it('reads details written as a list, in bold or not', () => {
    const text = [
      '# Stew',
      '- **Servings:** 6',
      '- Prep: 20 min',
      '- Cook: lots',
      '- Includes: Stock x3',
      '- Includes: Dumplings',
      '- **Source:** Me'
    ].join('\n')
    expect(parseRecipeMarkdown(text).recipe).toMatchObject({
      servings: 6,
      prepMinutes: 20,
      cookMinutes: null,
      source: 'Me',
      includes: [
        { title: 'Stock', amount: 3 },
        { title: 'Dumplings', amount: 1 }
      ]
    })
  })

  it('ignores headings inside code blocks and closing hashes', () => {
    const text =
      '# Bread ##\n\n## Instructions\n\n```\n# not a heading\n```\n\n## Included recipes\n'
    expect(parseRecipeMarkdown(text)).toEqual({
      recipe: recipe({ title: 'Bread', instructions: '```\n# not a heading\n```' }),
      included: []
    })
  })

  it('handles Windows line endings and a byte order mark', () => {
    const text = '﻿---\r\ntitle: Tea\r\n---\r\n# Tea\r\n\r\n## Ingredients\r\n- 1 tea bag\r\n'
    expect(parseRecipeMarkdown(text).recipe).toMatchObject({
      title: 'Tea',
      ingredients: [{ quantity: 1, unit: null, name: 'tea bag', note: null }]
    })
  })

  it('ignores front matter fields it cannot use', () => {
    const text = '---\ntitle: Tea\nincludes: lots\nprep_minutes: -5\nunknown: true\n---\n'
    expect(parseRecipeMarkdown(text).recipe).toEqual(recipe({ title: 'Tea' }))
    expect(parseRecipeMarkdown('---\n---\n# Tea\n').recipe.title).toBe('Tea')
    expect(parseRecipeMarkdown('---\n\n---\n# Tea\n## Instructions\n\n').recipe).toEqual(
      recipe({ title: 'Tea' })
    )
    expect(parseRecipeMarkdown('---\n- a list\n---\n# Tea\n').recipe.title).toBe('Tea')
  })

  it('explains files it cannot read', () => {
    expect(() => parseRecipeMarkdown('Just some notes.')).toThrow(
      new MarkdownError('This file has no recipe title (a line starting with "# ")')
    )
    expect(() => parseRecipeMarkdown('---\ntitle: [unclosed\n---\n# Tea')).toThrow(
      'The details at the top of the file could not be read'
    )
  })
})

describe('parseIngredient', () => {
  it('splits off a note after the first comma', () => {
    expect(parseIngredient('2 cups flour, sifted, then weighed')).toEqual({
      quantity: 2,
      unit: 'cups',
      name: 'flour',
      note: 'sifted, then weighed'
    })
    expect(parseIngredient('salt, ')).toEqual({
      quantity: null,
      unit: null,
      name: 'salt',
      note: null
    })
  })
})

describe('fileNameFor', () => {
  it('makes a safe file name from a title', () => {
    expect(fileNameFor('Apple Pie & Custard!')).toBe('apple-pie-custard.md')
    expect(fileNameFor('Crème brûlée')).toBe('creme-brulee.md')
    expect(fileNameFor('???')).toBe('recipe.md')
    expect(fileNameFor('x'.repeat(200))).toBe(`${'x'.repeat(80)}.md`)
  })
})
