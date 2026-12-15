import { openDatabase } from '../db/connection'
import { migrate } from '../db/migrations'
import { createRecipeRepository, type RecipeRepository } from './repository'
import type { RecipeInput } from '@shared/recipe'

let repo: RecipeRepository
let db: ReturnType<typeof openDatabase>

beforeEach(() => {
  db = openDatabase(':memory:')
  migrate(db)
  repo = createRecipeRepository(db)
})

const pancakes: RecipeInput = {
  title: '  Pancakes ',
  description: 'Fluffy weekend pancakes',
  servings: 4,
  prepMinutes: 10,
  cookMinutes: 15,
  instructions: '1. Mix.\n2. Cook.',
  source: '',
  ingredients: [
    { quantity: 1.5, unit: 'cup', name: 'flour' },
    { quantity: 2, unit: 'tbsp', name: 'sugar', note: 'or honey' },
    { name: 'salt' }
  ]
}

describe('recipe repository', () => {
  it('creates a recipe with trimmed fields and ordered ingredients', () => {
    const recipe = repo.create(pancakes)
    expect(recipe).toMatchObject({
      title: 'Pancakes',
      description: 'Fluffy weekend pancakes',
      servings: 4,
      prepMinutes: 10,
      cookMinutes: 15,
      instructions: '1. Mix.\n2. Cook.',
      source: null
    })
    expect(recipe.ingredients.map(({ id: _id, ...rest }) => rest)).toEqual([
      { quantity: 1.5, unit: 'cup', name: 'flour', note: null },
      { quantity: 2, unit: 'tbsp', name: 'sugar', note: 'or honey' },
      { quantity: null, unit: null, name: 'salt', note: null }
    ])
    expect(recipe.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(recipe.tags).toEqual([])
  })

  it('gets a recipe by id and returns null when missing', () => {
    const { id } = repo.create(pancakes)
    expect(repo.get(id)?.title).toBe('Pancakes')
    expect(repo.get(9999)).toBeNull()
  })

  it('lists summaries sorted by title, ignoring case', () => {
    repo.create({ title: 'waffles' })
    repo.create({ title: 'Salad', prepMinutes: 10 })
    repo.create(pancakes)
    repo.create({ title: 'Apple pie', cookMinutes: 50 })
    const list = repo.list()
    expect(list.map((r) => r.title)).toEqual(['Apple pie', 'Pancakes', 'Salad', 'waffles'])
    expect(list[0]).toMatchObject({ totalMinutes: 50, ingredientCount: 0 })
    expect(list[1]).toMatchObject({ totalMinutes: 25, ingredientCount: 3, servings: 4 })
    expect(list[2]).toMatchObject({ totalMinutes: 10 })
    expect(list[3]).toMatchObject({ totalMinutes: null })
  })

  it('updates fields and replaces ingredients', () => {
    const { id } = repo.create(pancakes)
    const updated = repo.update(id, {
      ...pancakes,
      title: 'Buttermilk pancakes',
      ingredients: [{ quantity: 1, unit: 'cup', name: 'buttermilk' }]
    })
    expect(updated.title).toBe('Buttermilk pancakes')
    expect(updated.ingredients.map((i) => i.name)).toEqual(['buttermilk'])
    expect(db.prepare('SELECT COUNT(*) AS n FROM ingredients').get()).toEqual({ n: 1 })
  })

  it('refuses to update a recipe that does not exist, changing nothing', () => {
    expect(() => repo.update(42, pancakes)).toThrow('Recipe 42 not found')
    expect(repo.list()).toEqual([])
  })

  it('deletes a recipe and its ingredients', () => {
    const { id } = repo.create(pancakes)
    expect(repo.delete(id)).toEqual({ deleted: true, usedIn: [] })
    expect(repo.get(id)).toBeNull()
    expect(db.prepare('SELECT COUNT(*) AS n FROM ingredients').get()).toEqual({ n: 0 })
    expect(repo.delete(id)).toEqual({ deleted: false, usedIn: [] })
  })

  it('rejects invalid input before touching the database', () => {
    expect(() => repo.create({ title: '   ' })).toThrow('Title is required')
    expect(() => repo.create({ title: 'x', servings: -1 })).toThrow()
    expect(() => repo.create({ title: 'x', ingredients: [{ name: '' }] })).toThrow(
      'Ingredient name is required'
    )
    expect(repo.list()).toEqual([])
  })

  it('rolls back a create if saving ingredients fails', () => {
    db.exec(`CREATE TRIGGER no_eggs BEFORE INSERT ON ingredients WHEN NEW.name = 'egg'
             BEGIN SELECT RAISE(ABORT, 'no eggs'); END`)
    expect(() => repo.create({ title: 'Omelette', ingredients: [{ name: 'egg' }] })).toThrow(
      'no eggs'
    )
    expect(repo.list()).toEqual([])
  })

  it('handles quotes and unicode safely', () => {
    const recipe = repo.create({
      title: `Grandma's "best" crème brûlée 🍮'); DROP TABLE recipes;--`
    })
    expect(repo.get(recipe.id)?.title).toBe(
      `Grandma's "best" crème brûlée 🍮'); DROP TABLE recipes;--`
    )
  })
})
