import type { DatabaseSync } from 'node:sqlite'
import { openDatabase } from '../db/connection'
import { migrate } from '../db/migrations'
import { ancestorIds, descendantIds, expandSections, height, heightAbove } from './components'
import { createRecipeRepository, type RecipeRepository } from './repository'

let db: DatabaseSync
let repo: RecipeRepository
let crust: number
let apple: number
let pecan: number

beforeEach(() => {
  db = openDatabase(':memory:')
  migrate(db)
  repo = createRecipeRepository(db)
  crust = repo.create({
    title: 'Pie crust',
    instructions: 'Rub butter into flour. Chill.',
    ingredients: [
      { quantity: 1.25, unit: 'cup', name: 'flour' },
      { quantity: 0.5, unit: 'cup', name: 'butter' },
      { name: 'salt' }
    ],
    tags: ['baking']
  }).id
  apple = repo.create({
    title: 'Apple pie',
    instructions: 'Fill the bottom crust, cover, bake.',
    ingredients: [
      { quantity: 6, name: 'apples' },
      { quantity: 2, unit: 'tbsp', name: 'butter' }
    ],
    components: [{ recipeId: crust, amount: 2 }],
    tags: ['dessert']
  }).id
  pecan = repo.create({
    title: 'Pecan pie',
    instructions: 'Fill and bake.',
    ingredients: [{ quantity: 2, unit: 'cup', name: 'pecans' }],
    components: [{ recipeId: crust }]
  }).id
})

const message = (fn: () => unknown) => {
  try {
    fn()
  } catch (error) {
    return (error as Error).message
  }
  return 'no error'
}

describe('saving components', () => {
  it('returns direct components with titles and amounts, and where a recipe is used', () => {
    expect(repo.get(apple)?.components).toEqual([
      { recipeId: crust, title: 'Pie crust', amount: 2 }
    ])
    expect(repo.get(crust)?.usedIn).toEqual([
      { id: apple, title: 'Apple pie' },
      { id: pecan, title: 'Pecan pie' }
    ])
    expect(repo.get(crust)?.components).toEqual([])
    expect(repo.list().find((r) => r.id === apple)?.includes).toEqual(['Pie crust'])
    expect(repo.list().find((r) => r.id === crust)?.includes).toEqual([])
  })

  it('keeps components in the order given and replaces them on update', () => {
    const glaze = repo.create({ title: 'Glaze' }).id
    repo.update(apple, {
      title: 'Apple pie',
      components: [{ recipeId: glaze }, { recipeId: crust, amount: 2 }]
    })
    expect(repo.get(apple)?.components.map((c) => c.title)).toEqual(['Glaze', 'Pie crust'])
    repo.update(apple, { title: 'Apple pie' })
    expect(repo.get(apple)?.components).toEqual([])
    expect(repo.get(crust)?.usedIn.map((r) => r.title)).toEqual(['Pecan pie'])
  })

  it('refuses a recipe that includes itself, directly or through another', () => {
    expect(
      message(() => repo.update(crust, { title: 'Pie crust', components: [{ recipeId: crust }] }))
    ).toBe("A recipe can't include itself")
    expect(
      message(() => repo.update(crust, { title: 'Pie crust', components: [{ recipeId: apple }] }))
    ).toBe('"Apple pie" already includes this recipe, so including it here would make a loop')
    expect(repo.get(crust)?.components).toEqual([])
  })

  it('refuses components that do not exist', () => {
    expect(message(() => repo.create({ title: 'Tart', components: [{ recipeId: 999 }] }))).toBe(
      'One of the included recipes no longer exists'
    )
    expect(repo.list()).toHaveLength(3)
  })

  it('limits nesting to three levels, counting recipes above and below', () => {
    const salt = repo.create({ title: 'Salt blend' }).id
    const flourMix = repo.create({ title: 'Flour mix', components: [{ recipeId: salt }] }).id
    const dough = repo.create({ title: 'Dough', components: [{ recipeId: flourMix }] }).id
    // Apple pie → Pie crust → Dough → Flour mix → Salt blend would be four levels.
    expect(
      message(() => repo.update(crust, { title: 'Pie crust', components: [{ recipeId: dough }] }))
    ).toBe('Recipes can be included at most 3 levels deep, and this would go deeper')
    // Apple pie → Pie crust → Flour mix → Salt blend is three levels, which is allowed.
    repo.update(crust, { title: 'Pie crust', components: [{ recipeId: flourMix }] })
    expect(height(db, apple)).toBe(3)
    expect(heightAbove(db, salt)).toBe(3)
  })
})

describe('graph helpers', () => {
  it('walks down and up the component graph', () => {
    const meal = repo.create({
      title: 'Pie party',
      components: [{ recipeId: apple }, { recipeId: pecan }]
    }).id
    expect([...descendantIds(db, meal)].sort()).toEqual([crust, apple, pecan].sort())
    expect(ancestorIds(db, crust).sort()).toEqual([apple, pecan, meal].sort())
    expect(height(db, meal)).toBe(2)
    expect(height(db, crust)).toBe(0)
    expect(heightAbove(db, meal)).toBe(0)
  })
})

describe('sections', () => {
  it('puts included recipes first with quantities multiplied, then the recipe itself', () => {
    const sections = repo.get(apple)!.sections
    expect(sections.map((s) => [s.title, s.amount, s.depth])).toEqual([
      ['Pie crust', 2, 1],
      ['Apple pie', 1, 0]
    ])
    expect(sections[0]!.ingredients.map((i) => [i.quantity, i.name])).toEqual([
      [2.5, 'flour'],
      [1, 'butter'],
      [null, 'salt']
    ])
    expect(sections[0]!.instructions).toBe('Rub butter into flour. Chill.')
    expect(sections[1]!.instructions).toBe('Fill the bottom crust, cover, bake.')
  })

  it('multiplies amounts through nested recipes', () => {
    const party = repo.create({
      title: 'Pie party',
      components: [{ recipeId: apple, amount: 3 }]
    }).id
    const sections = repo.get(party)!.sections
    expect(sections.map((s) => [s.title, s.amount])).toEqual([
      ['Pie crust', 6],
      ['Apple pie', 3],
      ['Pie party', 1]
    ])
    expect(sections[0]!.ingredients[0]!.quantity).toBe(7.5)
  })

  it('a recipe without components has one section', () => {
    expect(repo.get(crust)!.sections.map((s) => s.title)).toEqual(['Pie crust'])
  })

  it('stops instead of looping if the database were ever damaged', () => {
    db.exec(`PRAGMA ignore_check_constraints = ON;
             INSERT INTO recipe_components (recipe_id, component_id, position, amount) VALUES (${crust}, ${apple}, 0, 1)`)
    expect(expandSections(db, apple).map((s) => s.title)).toEqual(['Pie crust', 'Apple pie'])
    let deep = repo.create({ title: 'Level 0' }).id
    // Build an over-long chain directly in the database, past the walk limit.
    for (let i = 1; i <= 25; i++) {
      const next = repo.create({ title: `Level ${i}` }).id
      db.exec(`INSERT INTO recipe_components VALUES (${next}, ${deep}, 0, 1)`)
      deep = next
    }
    expect(expandSections(db, deep).length).toBeLessThanOrEqual(22)
  })
})

describe('deleting', () => {
  it('refuses to delete a recipe that others include, and says which', () => {
    expect(repo.delete(crust)).toEqual({
      deleted: false,
      usedIn: [
        { id: apple, title: 'Apple pie' },
        { id: pecan, title: 'Pecan pie' }
      ]
    })
    expect(repo.get(crust)).not.toBeNull()
  })

  it('deletes it once nothing includes it, and deleting a pie leaves the crust', () => {
    repo.delete(apple)
    repo.delete(pecan)
    expect(repo.get(crust)?.usedIn).toEqual([])
    expect(repo.delete(crust)).toEqual({ deleted: true, usedIn: [] })
  })
})

describe('search with components', () => {
  const titles = (text: string) => repo.search({ text }).map((r) => r.title)

  it('finds a recipe by the ingredients of the recipes it includes', () => {
    expect(titles('flour').sort()).toEqual(['Apple pie', 'Pecan pie', 'Pie crust'])
    expect(titles('pecans')).toEqual(['Pecan pie'])
  })

  it('updates every recipe that includes a component when the component changes', () => {
    repo.update(crust, {
      title: 'Pie crust',
      ingredients: [{ name: 'shortening' }, { name: 'flour' }]
    })
    expect(titles('shortening').sort()).toEqual(['Apple pie', 'Pecan pie', 'Pie crust'])
    expect(titles('salt')).toEqual([])
  })
})
