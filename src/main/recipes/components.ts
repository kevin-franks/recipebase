import type { DatabaseSync } from 'node:sqlite'
import {
  MAX_COMPONENT_DEPTH,
  USER_ERROR_NAME,
  type ComponentInput,
  type Ingredient,
  type RecipeRef,
  type RecipeSection
} from '@shared/recipe'

/** A safety stop for walks through the component graph, well past the allowed depth. */
const WALK_LIMIT = 20

/** Every recipe that `id` includes, directly or through other recipes. */
export function descendantIds(db: DatabaseSync, id: number): Set<number> {
  const rows = db
    .prepare(
      `WITH RECURSIVE d(id, depth) AS (
         SELECT component_id, 1 FROM recipe_components WHERE recipe_id = ?
         UNION
         SELECT rc.component_id, d.depth + 1 FROM recipe_components rc JOIN d ON rc.recipe_id = d.id
         WHERE d.depth < ${WALK_LIMIT})
       SELECT DISTINCT id FROM d`
    )
    .all(id) as { id: number }[]
  return new Set(rows.map((r) => r.id))
}

/** Every recipe that includes `id`, directly or through other recipes. */
export function ancestorIds(db: DatabaseSync, id: number): number[] {
  const rows = db
    .prepare(
      `WITH RECURSIVE a(id, depth) AS (
         SELECT recipe_id, 1 FROM recipe_components WHERE component_id = ?
         UNION
         SELECT rc.recipe_id, a.depth + 1 FROM recipe_components rc JOIN a ON rc.component_id = a.id
         WHERE a.depth < ${WALK_LIMIT})
       SELECT DISTINCT id FROM a`
    )
    .all(id) as { id: number }[]
  return rows.map((r) => r.id)
}

/** How many levels of components sit below a recipe (0 when it includes nothing). */
export function height(db: DatabaseSync, id: number): number {
  const row = db
    .prepare(
      `WITH RECURSIVE d(id, depth) AS (
         SELECT ?, 0
         UNION
         SELECT rc.component_id, d.depth + 1 FROM recipe_components rc JOIN d ON rc.recipe_id = d.id
         WHERE d.depth < ${WALK_LIMIT})
       SELECT MAX(depth) AS h FROM d`
    )
    .get(id) as { h: number }
  return row.h
}

/** How many levels of recipes sit above a recipe (0 when nothing includes it). */
export function heightAbove(db: DatabaseSync, id: number): number {
  const row = db
    .prepare(
      `WITH RECURSIVE a(id, depth) AS (
         SELECT ?, 0
         UNION
         SELECT rc.recipe_id, a.depth + 1 FROM recipe_components rc JOIN a ON rc.component_id = a.id
         WHERE a.depth < ${WALK_LIMIT})
       SELECT MAX(depth) AS h FROM a`
    )
    .get(id) as { h: number }
  return row.h
}

export class ComponentError extends Error {
  override name = USER_ERROR_NAME
}

/**
 * Checks that a recipe (`recipeId`, or null for a new one) may include `components`:
 * each exists, none is the recipe itself or already includes it, and nesting stays within limits.
 */
export function checkComponents(
  db: DatabaseSync,
  recipeId: number | null,
  components: ComponentInput[]
): void {
  if (components.length === 0) return
  const titleOf = db.prepare('SELECT title FROM recipes WHERE id = ?')
  let deepest = 0

  for (const { recipeId: componentId } of components) {
    if (componentId === recipeId) throw new ComponentError("A recipe can't include itself")
    const row = titleOf.get(componentId) as { title: string } | undefined
    if (!row) throw new ComponentError('One of the included recipes no longer exists')
    if (recipeId !== null && descendantIds(db, componentId).has(recipeId)) {
      throw new ComponentError(
        `"${row.title}" already includes this recipe, so including it here would make a loop`
      )
    }
    deepest = Math.max(deepest, height(db, componentId))
  }

  const above = recipeId === null ? 0 : heightAbove(db, recipeId)
  if (deepest + 1 + above > MAX_COMPONENT_DEPTH) {
    throw new ComponentError(
      `Recipes can be included at most ${MAX_COMPONENT_DEPTH} levels deep, and this would go deeper`
    )
  }
}

export function usedIn(db: DatabaseSync, id: number): RecipeRef[] {
  return db
    .prepare(
      `SELECT r.id, r.title FROM recipe_components rc JOIN recipes r ON r.id = rc.recipe_id
       WHERE rc.component_id = ? ORDER BY r.title COLLATE NOCASE`
    )
    .all(id) as unknown as RecipeRef[]
}

/**
 * Lays out a recipe the way it is cooked: each included recipe's section (with its own included
 * recipes before it), then the recipe's own section. Quantities are multiplied by every amount
 * on the way down.
 */
export function expandSections(db: DatabaseSync, id: number): RecipeSection[] {
  const recipe = db.prepare('SELECT id, title, instructions FROM recipes WHERE id = ?')
  const ingredients = db.prepare(
    'SELECT id, quantity, unit, name, note FROM ingredients WHERE recipe_id = ? ORDER BY position'
  )
  const components = db.prepare(
    'SELECT component_id AS id, amount FROM recipe_components WHERE recipe_id = ? ORDER BY position'
  )
  const sections: RecipeSection[] = []

  function visit(recipeId: number, amount: number, depth: number, path: Set<number>): void {
    // Saved data never loops or nests this deep; this only guards against a damaged database.
    if (path.has(recipeId) || depth > WALK_LIMIT) return
    const row = recipe.get(recipeId) as { id: number; title: string; instructions: string | null }
    const nextPath = new Set(path).add(recipeId)
    for (const child of components.all(recipeId) as { id: number; amount: number }[]) {
      visit(child.id, amount * child.amount, depth + 1, nextPath)
    }
    sections.push({
      recipeId,
      title: row.title,
      amount,
      depth,
      instructions: row.instructions,
      ingredients: (ingredients.all(recipeId) as unknown as Ingredient[]).map((i) => ({
        ...i,
        quantity: i.quantity === null ? null : i.quantity * amount
      }))
    })
  }

  visit(id, 1, 0, new Set())
  return sections
}
