import type { DatabaseSync } from 'node:sqlite'
import { USER_ERROR_NAME } from '@shared/recipe'
import {
  isTapWater,
  mergeEntries,
  parseIngredientLine,
  ShoppingListInputSchema,
  type Aisle,
  type ListEntry,
  type ListRecipe,
  type ListRecipeInput,
  type ShoppingItem,
  type ShoppingList,
  type ShoppingListInput,
  type ShoppingListSummary
} from '@shared/shopping'
import { inTransaction } from '../db/transaction'
import { expandSections } from '../recipes/components'
import type { UnitSystem } from '@shared/units'

/** A problem the person can fix, shown to them as written. */
export class ShoppingError extends Error {
  override name = USER_ERROR_NAME
}

interface ListRow {
  id: number
  name: string
  created_at: string
  updated_at: string
}

interface ItemRow {
  id: number
  name: string
  quantity: number | null
  unit: string | null
  aisle: Aisle
  checked: number
  sources: string
}

interface SummaryRow {
  id: number
  name: string
  updated_at: string
  item_count: number
  checked_count: number
  recipes: string | null
}

export interface ShoppingRepository {
  list(): ShoppingListSummary[]
  get(id: number): ShoppingList | null
  create(input: ShoppingListInput): ShoppingList
  rename(id: number, name: string): ShoppingList
  delete(id: number): boolean
  /** Adds recipes' ingredients, merging them into items that are not checked off yet. */
  addRecipes(id: number, recipes: Required<ListRecipeInput>[]): ShoppingList
  /** Adds a typed item such as "2 cups milk", merging it the same way. */
  addItem(id: number, text: string): ShoppingList
  setChecked(itemId: number, checked: boolean): ShoppingList
  deleteItem(itemId: number): ShoppingList
  /** Removes every checked item from a list. */
  clearChecked(id: number): ShoppingList
}

/** `units` gives the unit system lists use, read each time items are merged. */
export function createShoppingRepository(
  db: DatabaseSync,
  units: () => UnitSystem = () => 'us'
): ShoppingRepository {
  const statements = {
    summaries: db.prepare(`
      SELECT l.id, l.name, l.updated_at,
        (SELECT COUNT(*) FROM shopping_list_items i WHERE i.list_id = l.id) AS item_count,
        (SELECT COUNT(*) FROM shopping_list_items i WHERE i.list_id = l.id AND i.checked = 1)
          AS checked_count,
        (SELECT group_concat(title, char(31)) FROM (
           SELECT title FROM shopping_list_recipes r WHERE r.list_id = l.id ORDER BY position))
          AS recipes
      FROM shopping_lists l
      ORDER BY l.updated_at DESC, l.id DESC`),
    list: db.prepare('SELECT id, name, created_at, updated_at FROM shopping_lists WHERE id = ?'),
    recipes: db.prepare(
      `SELECT recipe_id AS recipeId, title, scale FROM shopping_list_recipes
       WHERE list_id = ? ORDER BY position`
    ),
    items: db.prepare(
      `SELECT id, name, quantity, unit, aisle, checked, sources FROM shopping_list_items
       WHERE list_id = ? ORDER BY position, id`
    ),
    insertList: db.prepare('INSERT INTO shopping_lists (name) VALUES (?)'),
    rename: db.prepare('UPDATE shopping_lists SET name = ? WHERE id = ?'),
    touch: db.prepare(
      "UPDATE shopping_lists SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?"
    ),
    deleteList: db.prepare('DELETE FROM shopping_lists WHERE id = ?'),
    recipeTitle: db.prepare('SELECT title FROM recipes WHERE id = ?'),
    listRecipe: db.prepare(
      'SELECT rowid, scale FROM shopping_list_recipes WHERE list_id = ? AND recipe_id = ?'
    ),
    insertRecipe: db.prepare(
      `INSERT INTO shopping_list_recipes (list_id, position, recipe_id, title, scale)
       VALUES (?, (SELECT COUNT(*) FROM shopping_list_recipes WHERE list_id = ?), ?, ?, ?)`
    ),
    rescaleRecipe: db.prepare('UPDATE shopping_list_recipes SET scale = ? WHERE rowid = ?'),
    openItems: db.prepare(
      `SELECT id, name, quantity, unit, aisle, checked, sources FROM shopping_list_items
       WHERE list_id = ? AND checked = 0 ORDER BY position, id`
    ),
    deleteOpenItems: db.prepare(
      'DELETE FROM shopping_list_items WHERE list_id = ? AND checked = 0'
    ),
    insertItem: db.prepare(
      `INSERT INTO shopping_list_items (list_id, position, name, quantity, unit, aisle, sources)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ),
    lastPosition: db.prepare(
      'SELECT COALESCE(MAX(position), -1) AS position FROM shopping_list_items WHERE list_id = ?'
    ),
    itemList: db.prepare('SELECT list_id AS listId FROM shopping_list_items WHERE id = ?'),
    check: db.prepare('UPDATE shopping_list_items SET checked = ? WHERE id = ?'),
    deleteItem: db.prepare('DELETE FROM shopping_list_items WHERE id = ?'),
    clearChecked: db.prepare('DELETE FROM shopping_list_items WHERE list_id = ? AND checked = 1')
  }

  function get(id: number): ShoppingList | null {
    const row = statements.list.get(id) as ListRow | undefined
    if (!row) return null
    return {
      id: row.id,
      name: row.name,
      recipes: statements.recipes.all(id) as unknown as ListRecipe[],
      items: (statements.items.all(id) as unknown as ItemRow[]).map(toItem),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }

  function mustGet(id: number): ShoppingList {
    const list = get(id)
    if (!list) throw new ShoppingError('This shopping list no longer exists')
    return list
  }

  function touched(id: number): ShoppingList {
    statements.touch.run(id)
    return mustGet(id)
  }

  /** Every ingredient a recipe needs, its included recipes too, for `scale` batches. */
  function recipeEntries(recipeId: number, scale: number, title: string): ListEntry[] {
    return expandSections(db, recipeId).flatMap((section) =>
      section.ingredients
        .filter((i) => !isTapWater(i.name))
        .map((i) => ({
          quantity: i.quantity === null ? null : i.quantity * scale,
          unit: i.unit,
          name: i.name,
          sources: [title]
        }))
    )
  }

  /** Merges new entries into the items that are not checked off, then saves them in order. */
  function mergeIntoList(listId: number, entries: ListEntry[]): void {
    const open = (statements.openItems.all(listId) as unknown as ItemRow[]).map(toItem)
    const merged = mergeEntries([...open, ...entries], units())
    statements.deleteOpenItems.run(listId)
    let position = (statements.lastPosition.get(listId) as { position: number }).position
    for (const item of merged) {
      position += 1
      statements.insertItem.run(
        listId,
        position,
        item.name,
        item.quantity,
        item.unit,
        item.aisle,
        JSON.stringify(item.sources)
      )
    }
  }

  function addRecipesTo(listId: number, recipes: Required<ListRecipeInput>[]): void {
    const entries: ListEntry[] = []
    for (const { recipeId, scale } of recipes) {
      const recipe = statements.recipeTitle.get(recipeId) as { title: string } | undefined
      if (!recipe) throw new ShoppingError('One of the recipes no longer exists')
      const existing = statements.listRecipe.get(listId, recipeId) as
        { rowid: number; scale: number } | undefined
      if (existing) statements.rescaleRecipe.run(existing.scale + scale, existing.rowid)
      else statements.insertRecipe.run(listId, listId, recipeId, recipe.title, scale)
      entries.push(...recipeEntries(recipeId, scale, recipe.title))
    }
    mergeIntoList(listId, entries)
  }

  function listOfItem(itemId: number): number {
    const row = statements.itemList.get(itemId) as { listId: number } | undefined
    if (!row) throw new ShoppingError('This item is no longer on the list')
    return row.listId
  }

  return {
    list() {
      return (statements.summaries.all() as unknown as SummaryRow[]).map((row) => ({
        id: row.id,
        name: row.name,
        recipes: row.recipes ? row.recipes.split('\u001f') : [],
        itemCount: row.item_count,
        checkedCount: row.checked_count,
        updatedAt: row.updated_at
      }))
    },

    get,

    create(input) {
      const { name, recipes } = ShoppingListInputSchema.parse(input)
      const id = inTransaction(db, () => {
        const listId = Number(statements.insertList.run(name).lastInsertRowid)
        addRecipesTo(listId, recipes)
        return listId
      })
      return mustGet(id)
    },

    rename(id, name) {
      statements.rename.run(name, id)
      return touched(id)
    },

    delete(id) {
      return statements.deleteList.run(id).changes > 0
    },

    addRecipes(id, recipes) {
      mustGet(id)
      inTransaction(db, () => addRecipesTo(id, recipes))
      return touched(id)
    },

    addItem(id, text) {
      mustGet(id)
      const line = parseIngredientLine(text)
      inTransaction(db, () => mergeIntoList(id, [{ ...line, sources: [] }]))
      return touched(id)
    },

    setChecked(itemId, checked) {
      const listId = listOfItem(itemId)
      statements.check.run(checked ? 1 : 0, itemId)
      return touched(listId)
    },

    deleteItem(itemId) {
      const listId = listOfItem(itemId)
      statements.deleteItem.run(itemId)
      return touched(listId)
    },

    clearChecked(id) {
      mustGet(id)
      statements.clearChecked.run(id)
      return touched(id)
    }
  }
}

function toItem(row: ItemRow): ShoppingItem {
  return {
    id: row.id,
    name: row.name,
    quantity: row.quantity,
    unit: row.unit,
    aisle: row.aisle,
    checked: row.checked === 1,
    sources: JSON.parse(row.sources) as string[]
  }
}
