import type { DatabaseSync } from 'node:sqlite'
import {
  RecipeInputSchema,
  RecipeSearchSchema,
  type Component,
  type DeleteResult,
  type Ingredient,
  type Recipe,
  type RecipeInput,
  type RecipeSearch,
  type RecipeSummary,
  type TagCount,
  type ValidRecipeInput
} from '@shared/recipe'
import { ancestorIds, checkComponents, expandSections, usedIn } from './components'
import { toFtsQuery } from './search'

interface RecipeRow {
  id: number
  title: string
  description: string | null
  servings: number | null
  prep_minutes: number | null
  cook_minutes: number | null
  instructions: string | null
  source: string | null
  created_at: string
  updated_at: string
}

interface SummaryRow {
  id: number
  title: string
  description: string | null
  servings: number | null
  prep_minutes: number | null
  cook_minutes: number | null
  ingredient_count: number
  tags: string | null
  includes: string | null
  updated_at: string
}

function totalMinutes(prep: number | null, cook: number | null): number | null {
  return prep === null && cook === null ? null : (prep ?? 0) + (cook ?? 0)
}

/** Tag names are joined with a character that cannot appear in a normalized tag. */
const TAG_SEPARATOR = '\u001f'

const SUMMARY_COLUMNS = `
  r.id, r.title, r.description, r.servings, r.prep_minutes, r.cook_minutes, r.updated_at,
  (SELECT COUNT(*) FROM ingredients i WHERE i.recipe_id = r.id) AS ingredient_count,
  (SELECT group_concat(name, char(31)) FROM (
     SELECT t.name FROM recipe_tags rt JOIN tags t ON t.id = rt.tag_id
     WHERE rt.recipe_id = r.id ORDER BY t.name)) AS tags,
  (SELECT group_concat(title, char(31)) FROM (
     SELECT c.title FROM recipe_components rc JOIN recipes c ON c.id = rc.component_id
     WHERE rc.recipe_id = r.id ORDER BY rc.position)) AS includes`

export interface RecipeRepository {
  list(): RecipeSummary[]
  search(query: RecipeSearch): RecipeSummary[]
  get(id: number): Recipe | null
  create(input: RecipeInput): Recipe
  update(id: number, input: RecipeInput): Recipe
  delete(id: number): DeleteResult
  listTags(): TagCount[]
}

export function createRecipeRepository(db: DatabaseSync): RecipeRepository {
  const statements = {
    get: db.prepare('SELECT * FROM recipes WHERE id = ?'),
    ingredients: db.prepare(
      'SELECT id, quantity, unit, name, note FROM ingredients WHERE recipe_id = ? ORDER BY position'
    ),
    recipeTags: db.prepare(`
      SELECT t.name FROM recipe_tags rt JOIN tags t ON t.id = rt.tag_id
      WHERE rt.recipe_id = ? ORDER BY t.name`),
    insert: db.prepare(`
      INSERT INTO recipes (title, description, servings, prep_minutes, cook_minutes, instructions, source)
      VALUES (?, ?, ?, ?, ?, ?, ?)`),
    update: db.prepare(`
      UPDATE recipes
      SET title = ?, description = ?, servings = ?, prep_minutes = ?, cook_minutes = ?,
          instructions = ?, source = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ?`),
    delete: db.prepare('DELETE FROM recipes WHERE id = ?'),
    deleteIngredients: db.prepare('DELETE FROM ingredients WHERE recipe_id = ?'),
    insertIngredient: db.prepare(
      'INSERT INTO ingredients (recipe_id, position, quantity, unit, name, note) VALUES (?, ?, ?, ?, ?, ?)'
    ),
    deleteRecipeTags: db.prepare('DELETE FROM recipe_tags WHERE recipe_id = ?'),
    upsertTag: db.prepare(
      'INSERT INTO tags (name) VALUES (?) ON CONFLICT (name) DO UPDATE SET name = excluded.name RETURNING id'
    ),
    insertRecipeTag: db.prepare('INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (?, ?)'),
    deleteUnusedTags: db.prepare(
      'DELETE FROM tags WHERE NOT EXISTS (SELECT 1 FROM recipe_tags rt WHERE rt.tag_id = tags.id)'
    ),
    deleteFts: db.prepare('DELETE FROM recipes_fts WHERE rowid = ?'),
    // A recipe's ingredients include those of every recipe it includes, so "butter" finds a pie.
    insertFts: db.prepare(`
      INSERT INTO recipes_fts (rowid, title, description, ingredients, tags)
      SELECT r.id, r.title, coalesce(r.description, ''),
             coalesce((
               WITH RECURSIVE parts(id, depth) AS (
                 SELECT r.id, 0
                 UNION
                 SELECT rc.component_id, parts.depth + 1 FROM recipe_components rc
                 JOIN parts ON rc.recipe_id = parts.id WHERE parts.depth < 20)
               SELECT group_concat(i.name, ' ') FROM ingredients i WHERE i.recipe_id IN (SELECT id FROM parts)
             ), ''),
             coalesce((SELECT group_concat(t.name, ' ') FROM recipe_tags rt JOIN tags t ON t.id = rt.tag_id
                       WHERE rt.recipe_id = r.id), '')
      FROM recipes r WHERE r.id = ?`),
    components: db.prepare(`
      SELECT rc.component_id AS recipeId, c.title, rc.amount FROM recipe_components rc
      JOIN recipes c ON c.id = rc.component_id WHERE rc.recipe_id = ? ORDER BY rc.position`),
    deleteComponents: db.prepare('DELETE FROM recipe_components WHERE recipe_id = ?'),
    insertComponent: db.prepare(
      'INSERT INTO recipe_components (recipe_id, component_id, position, amount) VALUES (?, ?, ?, ?)'
    ),
    listTags: db.prepare(`
      SELECT t.name, COUNT(*) AS count FROM tags t JOIN recipe_tags rt ON rt.tag_id = t.id
      GROUP BY t.id ORDER BY t.name`)
  }

  const fields = (r: ValidRecipeInput) =>
    [
      r.title,
      r.description,
      r.servings,
      r.prepMinutes,
      r.cookMinutes,
      r.instructions,
      r.source
    ] as const

  function writeChildren(recipeId: number, recipe: ValidRecipeInput): void {
    statements.deleteIngredients.run(recipeId)
    recipe.ingredients.forEach((ingredient, position) => {
      statements.insertIngredient.run(
        recipeId,
        position,
        ingredient.quantity,
        ingredient.unit,
        ingredient.name,
        ingredient.note
      )
    })

    statements.deleteRecipeTags.run(recipeId)
    for (const tag of recipe.tags) {
      const { id: tagId } = statements.upsertTag.get(tag) as { id: number }
      statements.insertRecipeTag.run(recipeId, tagId)
    }
    statements.deleteUnusedTags.run()

    statements.deleteComponents.run(recipeId)
    recipe.components.forEach((component, position) => {
      statements.insertComponent.run(recipeId, component.recipeId, position, component.amount)
    })

    // This recipe's search row changes, and so do those of every recipe that includes it.
    for (const id of [recipeId, ...ancestorIds(db, recipeId)]) {
      statements.deleteFts.run(id)
      statements.insertFts.run(id)
    }
  }

  function transaction<T>(work: () => T): T {
    db.exec('BEGIN')
    try {
      const result = work()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  function toSummary(row: SummaryRow): RecipeSummary {
    return {
      id: row.id,
      title: row.title,
      tags: row.tags ? row.tags.split(TAG_SEPARATOR) : [],
      includes: row.includes ? row.includes.split(TAG_SEPARATOR) : [],
      description: row.description,
      servings: row.servings,
      totalMinutes: totalMinutes(row.prep_minutes, row.cook_minutes),
      ingredientCount: row.ingredient_count,
      updatedAt: row.updated_at
    }
  }

  function search(query: RecipeSearch): RecipeSummary[] {
    const { text, tags, match } = RecipeSearchSchema.parse(query)
    const fts = toFtsQuery(text)
    const where: string[] = []
    const params: (string | number)[] = []
    let from = 'recipes r'
    let order = 'r.title COLLATE NOCASE, r.id'

    if (fts) {
      // bm25 weights: title matters most, then tags, ingredients and description.
      from = 'recipes_fts f JOIN recipes r ON r.id = f.rowid'
      where.push('recipes_fts MATCH ?')
      params.push(fts)
      order = 'bm25(recipes_fts, 10.0, 2.0, 4.0, 5.0), r.title COLLATE NOCASE'
    }

    if (tags.length > 0) {
      const placeholders = tags.map(() => '?').join(', ')
      const having = match === 'all' ? `HAVING COUNT(*) = ${tags.length}` : ''
      where.push(`r.id IN (
        SELECT rt.recipe_id FROM recipe_tags rt JOIN tags t ON t.id = rt.tag_id
        WHERE t.name IN (${placeholders}) GROUP BY rt.recipe_id ${having})`)
      params.push(...tags)
    }

    const sql = `SELECT ${SUMMARY_COLUMNS} FROM ${from}
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY ${order}`
    return (db.prepare(sql).all(...params) as unknown as SummaryRow[]).map(toSummary)
  }

  function get(id: number): Recipe | null {
    const row = statements.get.get(id) as RecipeRow | undefined
    if (!row) return null
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      servings: row.servings,
      prepMinutes: row.prep_minutes,
      cookMinutes: row.cook_minutes,
      instructions: row.instructions,
      source: row.source,
      ingredients: statements.ingredients.all(id) as unknown as Ingredient[],
      tags: (statements.recipeTags.all(id) as { name: string }[]).map((t) => t.name),
      components: statements.components.all(id) as unknown as Component[],
      usedIn: usedIn(db, id),
      sections: expandSections(db, id),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }

  return {
    list: () => search({}),
    search,
    get,

    create(input) {
      const recipe = RecipeInputSchema.parse(input)
      const id = transaction(() => {
        checkComponents(db, null, recipe.components)
        const { lastInsertRowid } = statements.insert.run(...fields(recipe))
        writeChildren(Number(lastInsertRowid), recipe)
        return Number(lastInsertRowid)
      })
      return get(id) as Recipe
    },

    update(id, input) {
      const recipe = RecipeInputSchema.parse(input)
      transaction(() => {
        const { changes } = statements.update.run(...fields(recipe), id)
        if (changes === 0) throw new Error(`Recipe ${id} not found`)
        checkComponents(db, id, recipe.components)
        writeChildren(id, recipe)
      })
      return get(id) as Recipe
    },

    delete(id) {
      return transaction(() => {
        const users = usedIn(db, id)
        if (users.length > 0) return { deleted: false, usedIn: users }
        // Recipes this one included lose a parent, so their search rows stay as they are.
        const deleted = statements.delete.run(id).changes > 0
        statements.deleteUnusedTags.run()
        return { deleted, usedIn: [] }
      })
    },

    listTags: () => statements.listTags.all() as unknown as TagCount[]
  }
}
