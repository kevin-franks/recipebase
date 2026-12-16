import { openDatabase } from '../db/connection'
import { migrate } from '../db/migrations'
import { createRecipeRepository, type RecipeRepository } from '../recipes/repository'
import { createShoppingRepository, type ShoppingRepository } from './repository'
import { itemLabel } from '@shared/shopping'

let db: ReturnType<typeof openDatabase>
let recipes: RecipeRepository
let lists: ShoppingRepository
let crust: number
let apple: number
let pecan: number

beforeEach(() => {
  db = openDatabase(':memory:')
  migrate(db)
  recipes = createRecipeRepository(db)
  lists = createShoppingRepository(db)
  crust = recipes.create({
    title: 'Pie crust',
    ingredients: [
      { quantity: 1.25, unit: 'cup', name: 'flour' },
      { quantity: 0.5, unit: 'cup', name: 'cold butter' },
      { quantity: 3, unit: 'tbsp', name: 'ice water' },
      { name: 'salt' }
    ]
  }).id
  apple = recipes.create({
    title: 'Apple pie',
    components: [{ recipeId: crust, amount: 2 }],
    ingredients: [
      { quantity: 6, name: 'apples' },
      { quantity: 2, unit: 'tbsp', name: 'butter' }
    ]
  }).id
  pecan = recipes.create({
    title: 'Pecan pie',
    components: [{ recipeId: crust }],
    ingredients: [
      { quantity: 2, unit: 'cups', name: 'pecans' },
      { quantity: 3, name: 'eggs' }
    ]
  }).id
})

afterEach(() => db.close())

const labels = (id: number) => lists.get(id)!.items.map((i) => itemLabel(i))

describe('shopping list repository', () => {
  it('combines two pies and their shared crust into one list', () => {
    const list = lists.create({
      name: ' Weekend baking ',
      recipes: [{ recipeId: apple }, { recipeId: pecan }]
    })
    expect(list).toMatchObject({
      name: 'Weekend baking',
      recipes: [
        { recipeId: apple, title: 'Apple pie', scale: 1 },
        { recipeId: pecan, title: 'Pecan pie', scale: 1 }
      ]
    })
    // Three crusts in all: 3 3/4 cups flour, and 1 1/2 cups + 2 tbsp = 1 5/8 cups butter.
    // The crust's ice water comes from the tap, so it is left off.
    expect(labels(list.id)).toEqual([
      '6 apples',
      '1 5/8 cups butter',
      '3 eggs',
      '3 3/4 cups flour',
      '2 cups pecans',
      'salt'
    ])
    const butter = list.items.find((i) => i.name === 'butter')!
    expect(butter.sources).toEqual(['Apple pie', 'Pecan pie'])
    expect(butter.aisle).toBe('Dairy & eggs')
  })

  it('makes lists in metric when that is the chosen system', () => {
    const metric = createShoppingRepository(db, () => 'metric')
    const list = metric.create({ name: 'Pie', recipes: [{ recipeId: pecan }] })
    expect(list.items.find((i) => i.name === 'flour')).toMatchObject({ quantity: 300, unit: 'ml' })
    expect(list.items.find((i) => i.name === 'pecans')).toMatchObject({ quantity: 480, unit: 'ml' })
  })

  it('scales a recipe by the number of batches', () => {
    const list = lists.create({ name: 'Party', recipes: [{ recipeId: pecan, scale: 2 }] })
    expect(labels(list.id)).toContain('6 eggs')
    expect(labels(list.id)).toContain('4 cups pecans')
    expect(labels(list.id)).toContain('2 1/2 cups flour')
  })

  it('makes an empty list for typing items by hand', () => {
    const list = lists.create({ name: 'Groceries' })
    expect(list.items).toEqual([])
    const updated = lists.addItem(list.id, '2 cups milk')
    expect(updated.items).toMatchObject([
      { name: 'milk', quantity: 2, unit: 'cup', aisle: 'Dairy & eggs', checked: false, sources: [] }
    ])
    expect(lists.addItem(list.id, '1 cup milk').items).toMatchObject([
      { name: 'milk', quantity: 3, unit: 'cup' }
    ])
  })

  it('merges added recipes into open items but leaves checked items alone', () => {
    const list = lists.create({ name: 'Pie', recipes: [{ recipeId: pecan }] })
    const eggs = list.items.find((i) => i.name === 'eggs')!
    lists.setChecked(eggs.id, true)
    const updated = lists.addRecipes(list.id, [{ recipeId: pecan, scale: 1 }])
    expect(updated.recipes).toEqual([{ recipeId: pecan, title: 'Pecan pie', scale: 2 }])
    expect(updated.items.filter((i) => i.name === 'eggs')).toMatchObject([
      { quantity: 3, checked: true },
      { quantity: 3, checked: false }
    ])
    expect(updated.items.find((i) => i.name === 'pecans')).toMatchObject({ quantity: 4 })
  })

  it('checks items off and back on', () => {
    const list = lists.create({ name: 'Pie', recipes: [{ recipeId: apple }] })
    const first = list.items[0]!
    expect(lists.setChecked(first.id, true).items[0]!.checked).toBe(true)
    expect(lists.setChecked(first.id, false).items[0]!.checked).toBe(false)
  })

  it('deletes items and clears checked ones', () => {
    const list = lists.create({ name: 'Pie', recipes: [{ recipeId: apple }] })
    const [a, b, c] = list.items
    expect(lists.deleteItem(a!.id).items).toHaveLength(list.items.length - 1)
    lists.setChecked(b!.id, true)
    lists.setChecked(c!.id, true)
    expect(lists.clearChecked(list.id).items).toHaveLength(list.items.length - 3)
  })

  it('renames, lists and deletes lists', () => {
    const first = lists.create({ name: 'One', recipes: [{ recipeId: apple }] })
    const second = lists.create({ name: 'Two' })
    lists.setChecked(first.items[0]!.id, true)
    expect(lists.rename(second.id, 'Groceries').name).toBe('Groceries')
    const summaries = lists.list()
    expect(summaries.map((s) => s.name)).toEqual(['Groceries', 'One'])
    expect(summaries[1]).toMatchObject({
      recipes: ['Apple pie'],
      itemCount: first.items.length,
      checkedCount: 1
    })
    expect(summaries[0]).toMatchObject({ recipes: [], itemCount: 0, checkedCount: 0 })
    expect(lists.delete(first.id)).toBe(true)
    expect(lists.delete(first.id)).toBe(false)
    expect(lists.get(first.id)).toBeNull()
    expect(db.prepare('SELECT COUNT(*) AS n FROM shopping_list_items').get()).toEqual({ n: 0 })
  })

  it('keeps a list when one of its recipes is deleted', () => {
    const list = lists.create({ name: 'Pie', recipes: [{ recipeId: pecan }] })
    recipes.delete(pecan)
    expect(lists.get(list.id)).toMatchObject({
      recipes: [{ recipeId: null, title: 'Pecan pie', scale: 1 }],
      items: list.items
    })
  })

  it('refuses recipes and lists that no longer exist, and saves nothing', () => {
    expect(() => lists.create({ name: 'Pie', recipes: [{ recipeId: 999 }] })).toThrow(
      'One of the recipes no longer exists'
    )
    expect(lists.list()).toEqual([])
    const list = lists.create({ name: 'Pie' })
    expect(() =>
      lists.addRecipes(list.id, [
        { recipeId: apple, scale: 1 },
        { recipeId: 999, scale: 1 }
      ])
    ).toThrow('One of the recipes no longer exists')
    expect(lists.get(list.id)!.items).toEqual([])
    expect(() => lists.addRecipes(999, [{ recipeId: apple, scale: 1 }])).toThrow(
      'This shopping list no longer exists'
    )
    expect(() => lists.addItem(999, 'milk')).toThrow('This shopping list no longer exists')
    expect(() => lists.rename(999, 'x')).toThrow('This shopping list no longer exists')
    expect(() => lists.clearChecked(999)).toThrow('This shopping list no longer exists')
    expect(() => lists.setChecked(999, true)).toThrow('This item is no longer on the list')
    expect(() => lists.deleteItem(999)).toThrow('This item is no longer on the list')
  })

  it('marks errors as ones to show the person', () => {
    try {
      lists.addItem(999, 'milk')
    } catch (error) {
      expect((error as Error).name).toBe('RecipeBaseError')
    }
    expect.assertions(1)
  })
})
