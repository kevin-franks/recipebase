import { DatabaseSync } from 'node:sqlite'
import { openDatabase } from '../db/connection'
import { migrate, MIGRATIONS } from '../db/migrations'
import { createRecipeRepository, type RecipeRepository } from './repository'

let db: DatabaseSync
let repo: RecipeRepository

beforeEach(() => {
  db = openDatabase(':memory:')
  migrate(db)
  repo = createRecipeRepository(db)
  repo.create({
    title: 'Chicken noodle soup',
    description: 'Comforting and quick',
    ingredients: [{ name: 'chicken thighs' }, { name: 'egg noodles' }, { name: 'carrots' }],
    tags: ['Soup', 'Quick', 'Weeknight']
  })
  repo.create({
    title: 'Lentil soup',
    description: 'Hearty vegan soup',
    ingredients: [{ name: 'red lentils' }, { name: 'carrots' }],
    tags: ['soup', 'vegan']
  })
  repo.create({
    title: 'Crème brûlée',
    description: 'Classic custard dessert',
    ingredients: [{ name: 'cream' }, { name: 'sugar' }],
    tags: ['dessert']
  })
  repo.create({ title: 'Plain toast' })
})

const titles = (results: { title: string }[]) => results.map((r) => r.title)

describe('tags', () => {
  it('saves tags normalized and sorted, and returns them with recipes', () => {
    expect(repo.get(1)?.tags).toEqual(['quick', 'soup', 'weeknight'])
    expect(repo.list().find((r) => r.id === 2)?.tags).toEqual(['soup', 'vegan'])
    expect(repo.list().find((r) => r.id === 4)?.tags).toEqual([])
  })

  it('lists every tag with how many recipes use it', () => {
    expect(repo.listTags()).toEqual([
      { name: 'dessert', count: 1 },
      { name: 'quick', count: 1 },
      { name: 'soup', count: 2 },
      { name: 'vegan', count: 1 },
      { name: 'weeknight', count: 1 }
    ])
  })

  it('replaces tags on update and removes tags no recipe uses', () => {
    repo.update(3, { title: 'Crème brûlée', tags: ['French', 'dessert'] })
    repo.update(1, { title: 'Chicken noodle soup', tags: ['soup'] })
    expect(repo.listTags().map((t) => t.name)).toEqual(['dessert', 'french', 'soup', 'vegan'])
  })

  it('removes unused tags when a recipe is deleted', () => {
    repo.delete(3)
    expect(repo.listTags().map((t) => t.name)).not.toContain('dessert')
  })
})

describe('search', () => {
  it('returns everything, sorted by title, for an empty search', () => {
    expect(titles(repo.search({}))).toEqual([
      'Chicken noodle soup',
      'Crème brûlée',
      'Lentil soup',
      'Plain toast'
    ])
  })

  it('finds words in titles, descriptions, ingredients and tags', () => {
    expect(titles(repo.search({ text: 'lentils' }))).toEqual(['Lentil soup'])
    expect(titles(repo.search({ text: 'custard' }))).toEqual(['Crème brûlée'])
    expect(titles(repo.search({ text: 'weeknight' }))).toEqual(['Chicken noodle soup'])
    expect(titles(repo.search({ text: 'carrots' })).sort()).toEqual([
      'Chicken noodle soup',
      'Lentil soup'
    ])
  })

  it('matches word prefixes, ignores case and accents, and requires every word', () => {
    expect(titles(repo.search({ text: 'NOOD' }))).toEqual(['Chicken noodle soup'])
    expect(titles(repo.search({ text: 'creme brulee' }))).toEqual(['Crème brûlée'])
    expect(titles(repo.search({ text: 'soup vegan' }))).toEqual(['Lentil soup'])
    expect(titles(repo.search({ text: 'soup chocolate' }))).toEqual([])
  })

  it('ranks title matches above description matches', () => {
    repo.create({ title: 'Bread', description: 'Great with soup' })
    expect(titles(repo.search({ text: 'soup' })).at(-1)).toBe('Bread')
  })

  it('treats search operators and punctuation as plain words', () => {
    expect(() => repo.search({ text: '"soup" OR NOT * (' })).not.toThrow()
    expect(titles(repo.search({ text: '?!' }))).toHaveLength(4)
  })

  it('filters by tags, matching all of them by default', () => {
    expect(titles(repo.search({ tags: ['soup'] }))).toEqual(['Chicken noodle soup', 'Lentil soup'])
    expect(titles(repo.search({ tags: ['soup', 'vegan'] }))).toEqual(['Lentil soup'])
    expect(titles(repo.search({ tags: ['Soup', 'Dessert'] }))).toEqual([])
    expect(titles(repo.search({ tags: ['no such tag'] }))).toEqual([])
  })

  it('can match any of the tags instead', () => {
    expect(titles(repo.search({ tags: ['vegan', 'dessert'], match: 'any' }))).toEqual([
      'Crème brûlée',
      'Lentil soup'
    ])
  })

  it('combines text and tags', () => {
    expect(titles(repo.search({ text: 'carrots', tags: ['vegan'] }))).toEqual(['Lentil soup'])
  })

  it('keeps the search index in step with edits and deletes', () => {
    repo.update(4, { title: 'Garlic toast', ingredients: [{ name: 'garlic' }], tags: ['snack'] })
    expect(titles(repo.search({ text: 'garlic' }))).toEqual(['Garlic toast'])
    expect(titles(repo.search({ text: 'plain' }))).toEqual([])
    expect(titles(repo.search({ text: 'snack' }))).toEqual(['Garlic toast'])
    repo.delete(4)
    expect(titles(repo.search({ text: 'garlic' }))).toEqual([])
    expect(db.prepare('SELECT COUNT(*) AS n FROM recipes_fts').get()).toEqual({ n: 3 })
  })
})

describe('migration 2', () => {
  it('indexes recipes saved before tags and search existed', () => {
    const old = new DatabaseSync(':memory:')
    migrate(old, { migrations: MIGRATIONS.filter((m) => m.version === 1) })
    old.exec(`INSERT INTO recipes (id, title, description) VALUES (1, 'Old soup', NULL);
              INSERT INTO ingredients (recipe_id, position, name) VALUES (1, 0, 'barley')`)
    migrate(old)
    const repo2 = createRecipeRepository(old)
    expect(titles(repo2.search({ text: 'barley' }))).toEqual(['Old soup'])
    expect(repo2.get(1)?.tags).toEqual([])
  })
})

describe('performance', () => {
  it('searches 1,000 recipes quickly', () => {
    const words = [
      'chicken',
      'beef',
      'tofu',
      'lentil',
      'pasta',
      'rice',
      'salad',
      'soup',
      'curry',
      'tacos'
    ]
    const tags = ['quick', 'vegan', 'dinner', 'lunch', 'spicy', 'kids', 'freezer', 'holiday']
    for (let i = 0; i < 1000; i++) {
      const w = words[i % words.length]!
      repo.create({
        title: `${w} recipe ${i}`,
        description: `A ${w} dish, version ${i}`,
        ingredients: Array.from({ length: 8 }, (_, j) => ({
          name: `${words[(i + j) % words.length]} part ${j}`
        })),
        tags: [tags[i % tags.length]!, tags[(i + 3) % tags.length]!]
      })
    }

    const queries = [
      { text: 'chicken' },
      { text: 'cur' },
      { tags: ['vegan'] },
      { text: 'soup', tags: ['quick', 'spicy'] },
      { tags: ['kids', 'dinner'], match: 'any' as const },
      {}
    ]
    const start = performance.now()
    for (const query of queries) expect(Array.isArray(repo.search(query))).toBe(true)
    const average = (performance.now() - start) / queries.length
    // "Instant" for a person is well under 100 ms; leave headroom for slow CI machines.
    expect(average).toBeLessThan(100)
    expect(repo.search({ text: 'chicken' }).length).toBeGreaterThanOrEqual(100)
  })
})
