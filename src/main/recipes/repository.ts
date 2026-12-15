import type { DatabaseSync } from 'node:sqlite'
import {
  RecipeInputSchema,
  type Ingredient,
  type Recipe,
  type RecipeInput,
  type RecipeSummary,
  type ValidRecipeInput
} from '@shared/recipe'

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
  updated_at: string
}

type IngredientRow = Ingredient

function totalMinutes(prep: number | null, cook: number | null): number | null {
  return prep === null && cook === null ? null : (prep ?? 0) + (cook ?? 0)
}

export interface RecipeRepository {
  list(): RecipeSummary[]
  get(id: number): Recipe | null
  create(input: RecipeInput): Recipe
  update(id: number, input: RecipeInput): Recipe
  delete(id: number): boolean
}

export function createRecipeRepository(db: DatabaseSync): RecipeRepository {
  const statements = {
    list: db.prepare(`
      SELECT r.id, r.title, r.description, r.servings, r.prep_minutes, r.cook_minutes, r.updated_at,
             (SELECT COUNT(*) FROM ingredients i WHERE i.recipe_id = r.id) AS ingredient_count
      FROM recipes r
      ORDER BY r.title COLLATE NOCASE, r.id`),
    get: db.prepare('SELECT * FROM recipes WHERE id = ?'),
    ingredients: db.prepare(
      'SELECT id, quantity, unit, name, note FROM ingredients WHERE recipe_id = ? ORDER BY position'
    ),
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
    )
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

  function writeIngredients(recipeId: number, recipe: ValidRecipeInput): void {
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
      ingredients: statements.ingredients.all(id) as unknown as IngredientRow[],
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }

  return {
    list() {
      return (statements.list.all() as unknown as SummaryRow[]).map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        servings: row.servings,
        totalMinutes: totalMinutes(row.prep_minutes, row.cook_minutes),
        ingredientCount: row.ingredient_count,
        updatedAt: row.updated_at
      }))
    },

    get,

    create(input) {
      const recipe = RecipeInputSchema.parse(input)
      const id = transaction(() => {
        const { lastInsertRowid } = statements.insert.run(...fields(recipe))
        writeIngredients(Number(lastInsertRowid), recipe)
        return Number(lastInsertRowid)
      })
      return get(id) as Recipe
    },

    update(id, input) {
      const recipe = RecipeInputSchema.parse(input)
      transaction(() => {
        const { changes } = statements.update.run(...fields(recipe), id)
        if (changes === 0) throw new Error(`Recipe ${id} not found`)
        writeIngredients(id, recipe)
      })
      return get(id) as Recipe
    },

    delete(id) {
      return statements.delete.run(id).changes > 0
    }
  }
}
