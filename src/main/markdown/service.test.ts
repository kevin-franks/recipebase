import { recipeToMarkdown, type MarkdownRecipe } from '@shared/markdown'
import { openDatabase } from '../db/connection'
import { migrate } from '../db/migrations'
import { createRecipeRepository, type RecipeRepository } from '../recipes/repository'
import { createSharingService, importAll, type PendingFile, type SharingService } from './service'

let db: ReturnType<typeof openDatabase>
let recipes: RecipeRepository
let sharing: SharingService

beforeEach(() => {
  db = openDatabase(':memory:')
  migrate(db)
  recipes = createRecipeRepository(db)
  sharing = createSharingService(db, recipes)
})

afterEach(() => db.close())

const blank = (title: string, overrides: Partial<MarkdownRecipe> = {}): MarkdownRecipe => ({
  title,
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

function pending(recipe: MarkdownRecipe, included: MarkdownRecipe[] = []): PendingFile {
  const read = sharing.read('pie.md', recipeToMarkdown(recipe, included))
  if ('error' in read) throw new Error(read.error)
  return read
}

function makePies() {
  const salt = recipes.create({ title: 'Flaky salt', ingredients: [{ name: 'salt' }] })
  const crust = recipes.create({
    title: 'Pie crust',
    instructions: 'Rub in the butter.',
    ingredients: [{ quantity: 1.25, unit: 'cup', name: 'flour' }],
    components: [{ recipeId: salt.id, amount: 0.5 }]
  })
  const apple = recipes.create({
    title: 'Apple pie',
    servings: 8,
    tags: ['dessert'],
    components: [{ recipeId: crust.id, amount: 2 }],
    ingredients: [{ quantity: 6, name: 'apples', note: 'peeled' }]
  })
  const tart = recipes.create({
    title: 'Tart',
    components: [{ recipeId: crust.id }, { recipeId: salt.id }]
  })
  return { salt, crust, apple, tart }
}

describe('exporting', () => {
  it('writes each recipe with every recipe it includes, once each', () => {
    const { apple, tart } = makePies()
    const files = sharing.exportFiles([apple.id, tart.id, 999])
    expect(files.map((f) => f.fileName)).toEqual(['apple-pie.md', 'tart.md'])
    expect(files[0]!.content).toContain('# Apple pie')
    expect(files[0]!.content).toContain('- 6 apples, peeled')
    expect(files[0]!.content).toContain('### Pie crust')
    expect(files[0]!.content).toContain('- Includes: Flaky salt ×0.5')
    expect(files[0]!.content).toContain('### Flaky salt')
    expect(files[1]!.content.match(/^### /gm)).toHaveLength(2)
  })
})

describe('importing', () => {
  it('re-creates an exported recipe and the recipes it includes in an empty collection', () => {
    const { apple } = makePies()
    const [file] = sharing.exportFiles([apple.id])
    const other = openDatabase(':memory:')
    migrate(other)
    const otherRecipes = createRecipeRepository(other)
    const otherSharing = createSharingService(other, otherRecipes)
    const read = otherSharing.read(file!.fileName, file!.content) as PendingFile

    expect(otherSharing.preview(read, '1')).toEqual({
      key: '1',
      fileName: 'apple-pie.md',
      title: 'Apple pie',
      ingredientCount: 1,
      tags: ['dessert'],
      duplicate: null,
      linked: [],
      added: ['Pie crust', 'Flaky salt'],
      missing: []
    })
    const saved = otherSharing.importFile(read, false)!
    const copy = otherRecipes.get(saved.id)!
    const original = recipes.get(apple.id)!
    const strip = (r: typeof copy) => ({
      ...r,
      id: 0,
      createdAt: '',
      updatedAt: '',
      ingredients: r.ingredients.map((i) => ({ ...i, id: 0 })),
      components: r.components.map((c) => ({ ...c, recipeId: 0 })),
      sections: r.sections.map((s) => ({
        ...s,
        recipeId: 0,
        ingredients: s.ingredients.map((i) => ({ ...i, id: 0 }))
      }))
    })
    expect(strip(copy)).toEqual(strip(original))
    expect(otherRecipes.list()).toHaveLength(3)
    other.close()
  })

  it('links included recipes you already have instead of copying them', () => {
    const { crust } = makePies()
    const file = pending(blank('Pecan pie', { includes: [{ title: 'pie crust', amount: 1 }] }), [
      blank('Pie crust', { ingredients: [{ name: 'different flour' }] })
    ])
    expect(sharing.preview(file, '1')).toMatchObject({ linked: ['Pie crust'], added: [] })
    const saved = sharing.importFile(file, false)!
    expect(recipes.get(saved.id)!.components).toEqual([
      { recipeId: crust.id, title: 'Pie crust', amount: 1 }
    ])
    expect(recipes.list().filter((r) => r.title === 'Pie crust')).toHaveLength(1)
  })

  it('skips a recipe you already have, or imports it as a numbered copy', () => {
    makePies()
    const file = pending(blank('Apple pie', { includes: [{ title: 'Pie crust', amount: 2 }] }))
    expect(sharing.preview(file, '1').duplicate).toBe('Apple pie')
    expect(sharing.importFile(file, false)).toBeNull()
    expect(sharing.importFile(file, true)).toMatchObject({ title: 'Apple pie (2)' })
    expect(sharing.importFile(file, true)).toMatchObject({ title: 'Apple pie (3)' })
  })

  it('leaves out included recipes that are missing or would make a loop', () => {
    const file = pending(
      blank('Pie', {
        includes: [
          { title: 'Crust', amount: 1 },
          { title: 'Mystery', amount: 1 }
        ]
      }),
      [
        blank('Crust', {
          includes: [
            { title: 'Pie', amount: 1 },
            { title: 'Crust', amount: 1 }
          ]
        })
      ]
    )
    expect(sharing.preview(file, '1')).toMatchObject({ added: ['Crust'], missing: ['Mystery'] })
    const saved = sharing.importFile(file, false)!
    const pie = recipes.get(saved.id)!
    expect(pie.components.map((c) => c.title)).toEqual(['Crust'])
    expect(recipes.get(pie.components[0]!.recipeId)!.components).toEqual([])
  })

  it('links a recipe included twice only once', () => {
    const file = pending(
      blank('Pie', {
        includes: [
          { title: 'Crust', amount: 1 },
          { title: 'crust', amount: 2 }
        ]
      }),
      [blank('Crust')]
    )
    expect(sharing.preview(file, '1').added).toEqual(['Crust'])
    const pie = recipes.get(sharing.importFile(file, false)!.id)!
    expect(pie.components).toMatchObject([{ title: 'Crust', amount: 1 }])
  })

  it('reports files that cannot be read', () => {
    expect(sharing.read('notes.md', 'no title here')).toEqual({
      fileName: 'notes.md',
      error: 'This file has no recipe title (a line starting with "# ")'
    })
  })
})

describe('importAll', () => {
  it('imports each file on its own and reports what happened', () => {
    const { apple } = makePies()
    recipes.create({ title: 'Deep', components: [{ recipeId: apple.id }] })
    const good = pending(blank('Soup', { ingredients: [{ name: 'water' }] }))
    const duplicate = pending(blank('Tart'))
    const tooLong = pending(blank('x'.repeat(201)))
    const tooDeep = pending(blank('Big', { includes: [{ title: 'Deep', amount: 1 }] }))
    const result = importAll(sharing, [
      { file: good, asCopy: false },
      { file: duplicate, asCopy: false },
      { file: tooLong, asCopy: false },
      { file: tooDeep, asCopy: false }
    ])
    expect(result.imported).toMatchObject([{ title: 'Soup' }])
    expect(result.skipped).toEqual(['Tart'])
    expect(result.failed).toEqual([
      { fileName: 'pie.md', error: 'title: Too big: expected string to have <=200 characters' },
      {
        fileName: 'pie.md',
        error: 'Recipes can be included at most 3 levels deep, and this would go deeper'
      }
    ])
    // A failed file saves nothing, not even its included recipes.
    expect(recipes.list().map((r) => r.title)).not.toContain('Big')
  })

  it('describes unexpected failures in general terms', () => {
    const broken = {
      importFile: () => {
        throw new Error('disk I/O error')
      }
    } as unknown as SharingService
    const issueless = {
      importFile: () => {
        throw Object.assign(new Error('bad'), { issues: [{ path: [], message: 'Invalid input' }] })
      }
    } as unknown as SharingService
    const file = { fileName: 'a.md', recipe: blank('A'), included: [] }
    expect(importAll(broken, [{ file, asCopy: false }]).failed).toEqual([
      { fileName: 'a.md', error: 'The recipe could not be saved' }
    ])
    expect(importAll(issueless, [{ file, asCopy: false }]).failed).toEqual([
      { fileName: 'a.md', error: 'Invalid input' }
    ])
  })
})
