import type { DatabaseSync } from 'node:sqlite'
import {
  fileNameFor,
  parseRecipeMarkdown,
  recipeToMarkdown,
  type MarkdownRecipe
} from '@shared/markdown'
import type { ImportPreview, ImportResult } from '@shared/sharing'
import { USER_ERROR_NAME, type Recipe } from '@shared/recipe'
import { inTransaction } from '../db/transaction'
import type { RecipeRepository } from '../recipes/repository'

function toMarkdownRecipe(recipe: Recipe): MarkdownRecipe {
  return {
    title: recipe.title,
    description: recipe.description,
    servings: recipe.servings,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    source: recipe.source,
    tags: recipe.tags,
    ingredients: recipe.ingredients.map(({ id: _id, ...ingredient }) => ingredient),
    instructions: recipe.instructions,
    includes: recipe.components.map((c) => ({ title: c.title, amount: c.amount }))
  }
}

/** A parsed file waiting to be imported. */
export interface PendingFile {
  fileName: string
  recipe: MarkdownRecipe
  included: MarkdownRecipe[]
}

export interface SharingService {
  /** Each recipe as a markdown file, with the recipes it includes in the same file. */
  exportFiles(ids: number[]): { fileName: string; content: string }[]
  /** Reads a file's text into something to preview, or an error to show. */
  read(fileName: string, text: string): PendingFile | { fileName: string; error: string }
  preview(file: PendingFile, key: string): ImportPreview
  /** Saves a file's recipes. Included recipes you already have are linked, not copied. */
  importFile(file: PendingFile, asCopy: boolean): { id: number; title: string } | null
}

export function createSharingService(db: DatabaseSync, recipes: RecipeRepository): SharingService {
  const byTitle = db.prepare(
    'SELECT id, title FROM recipes WHERE title = ? COLLATE NOCASE ORDER BY id LIMIT 1'
  )
  const findByTitle = (title: string) =>
    byTitle.get(title.trim()) as { id: number; title: string } | undefined

  function freeTitle(title: string): string {
    for (let n = 2; ; n++) {
      const candidate = `${title} (${n})`
      if (!findByTitle(candidate)) return candidate
    }
  }

  return {
    exportFiles(ids) {
      return ids.flatMap((id) => {
        const recipe = recipes.get(id)
        if (!recipe) return []
        // Every recipe it includes, at any depth, once each, in the order they are first used.
        const included: Recipe[] = []
        const seen = new Set([id])
        const visit = (parent: Recipe) => {
          for (const component of parent.components) {
            if (seen.has(component.recipeId)) continue
            seen.add(component.recipeId)
            const child = recipes.get(component.recipeId)!
            included.push(child)
            visit(child)
          }
        }
        visit(recipe)
        return [
          {
            fileName: fileNameFor(recipe.title),
            content: recipeToMarkdown(toMarkdownRecipe(recipe), included.map(toMarkdownRecipe))
          }
        ]
      })
    },

    read(fileName, text) {
      try {
        return { fileName, ...parseRecipeMarkdown(text) }
      } catch (error) {
        return { fileName, error: (error as Error).message }
      }
    },

    preview(file, key) {
      const inFile = new Set(file.included.map((r) => r.title.toLowerCase()))
      const linked: string[] = []
      const added: string[] = []
      const missing: string[] = []
      // The recipe itself is never one of its own parts.
      const seen = new Set([file.recipe.title.toLowerCase()])
      const walk = (recipe: MarkdownRecipe) => {
        for (const { title } of recipe.includes) {
          const lower = title.toLowerCase()
          if (seen.has(lower)) continue
          seen.add(lower)
          const existing = findByTitle(title)
          if (existing) linked.push(existing.title)
          else if (inFile.has(lower)) {
            added.push(title)
            walk(file.included.find((r) => r.title.toLowerCase() === lower)!)
          } else missing.push(title)
        }
      }
      walk(file.recipe)
      return {
        key,
        fileName: file.fileName,
        title: file.recipe.title,
        ingredientCount: file.recipe.ingredients.length,
        tags: file.recipe.tags,
        duplicate: findByTitle(file.recipe.title)?.title ?? null,
        linked,
        added,
        missing
      }
    },

    importFile(file, asCopy) {
      const existing = findByTitle(file.recipe.title)
      if (existing && !asCopy) return null
      return inTransaction(db, () => {
        /** Finds or makes each included recipe, then saves `recipe` with links to them. */
        function save(recipe: MarkdownRecipe, title: string, path: Set<string>): number {
          const components = recipe.includes.flatMap(({ title: part, amount }) => {
            const id = resolve(part, new Set(path).add(recipe.title.toLowerCase()))
            return id === null ? [] : [{ recipeId: id, amount }]
          })
          const unique = components.filter(
            (c, i) => components.findIndex((other) => other.recipeId === c.recipeId) === i
          )
          const { includes: _includes, ...fields } = recipe
          return recipes.create({ ...fields, title, components: unique }).id
        }

        function resolve(title: string, path: Set<string>): number | null {
          const lower = title.toLowerCase()
          const found = findByTitle(title)
          if (found) return found.id
          const part = file.included.find((r) => r.title.toLowerCase() === lower)
          // Not in the file, or a recipe that would include itself: leave that part out.
          if (!part || path.has(lower)) return null
          // Once saved, later references find it by title like any other recipe.
          return save(part, part.title, path)
        }

        const title = existing ? freeTitle(file.recipe.title) : file.recipe.title
        return { id: save(file.recipe, title, new Set()), title }
      })
    }
  }
}

/** Imports the chosen files, one at a time, so one bad file doesn't stop the rest. */
export function importAll(
  service: SharingService,
  files: { file: PendingFile; asCopy: boolean }[]
): ImportResult {
  const result: ImportResult = { imported: [], skipped: [], failed: [] }
  for (const { file, asCopy } of files) {
    try {
      const saved = service.importFile(file, asCopy)
      if (saved) result.imported.push(saved)
      else result.skipped.push(file.recipe.title)
    } catch (error) {
      result.failed.push({
        fileName: file.fileName,
        error: describe(error)
      })
    }
  }
  return result
}

/** Messages meant for people pass through, validation errors name the field, others are general. */
function describe(error: unknown): string {
  if ((error as Error).name === USER_ERROR_NAME) return (error as Error).message
  const issues = (error as { issues?: { path: PropertyKey[]; message: string }[] }).issues
  if (issues?.[0]) {
    const { path, message } = issues[0]
    return path.length > 0 ? `${path.join(' ')}: ${message}` : message
  }
  return 'The recipe could not be saved'
}
