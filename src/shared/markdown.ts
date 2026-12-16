import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'
import { z } from 'zod'
import { formatQuantity } from './quantity'
import type { IngredientInput } from './recipe'
import { parseIngredientLine } from './shopping'

/** A recipe as it is written to, or read from, a markdown file. */
export interface MarkdownRecipe {
  title: string
  description: string | null
  servings: number | null
  prepMinutes: number | null
  cookMinutes: number | null
  source: string | null
  tags: string[]
  ingredients: IngredientInput[]
  instructions: string | null
  /** Other recipes this one includes, by title. Their own sections follow in the same file. */
  includes: { title: string; amount: number }[]
}

/** Format version written to front matter, so later versions can read older files. */
export const MARKDOWN_VERSION = 1

const INCLUDED_HEADING = 'Included recipes'

/** "Apple pie & Co." → "apple-pie-co" */
export function fileNameFor(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
  return `${slug || 'recipe'}.md`
}

function ingredientLine(i: IngredientInput): string {
  const amount = [formatQuantity(i.quantity ?? null), i.unit ?? ''].filter(Boolean).join(' ')
  const text = amount ? `${amount} ${i.name}` : i.name
  return `- ${i.note ? `${text}, ${i.note}` : text}`
}

/** "Serves 8", "Prep 30 min" and the rest, as a list under an included recipe's heading. */
function detailLines(recipe: MarkdownRecipe): string[] {
  const lines: string[] = []
  if (recipe.servings !== null) lines.push(`- Serves: ${recipe.servings}`)
  if (recipe.prepMinutes !== null) lines.push(`- Prep minutes: ${recipe.prepMinutes}`)
  if (recipe.cookMinutes !== null) lines.push(`- Cook minutes: ${recipe.cookMinutes}`)
  if (recipe.tags.length > 0) lines.push(`- Tags: ${recipe.tags.join(', ')}`)
  for (const include of recipe.includes) {
    lines.push(`- Includes: ${include.title}${include.amount === 1 ? '' : ` ×${include.amount}`}`)
  }
  if (recipe.source) lines.push(`- Source: ${recipe.source}`)
  return lines
}

function body(recipe: MarkdownRecipe, level: number, details: string[]): string[] {
  const hashes = '#'.repeat(level)
  const lines = [`${hashes} ${recipe.title}`, '']
  if (details.length > 0) lines.push(...details, '')
  if (recipe.description) lines.push(recipe.description, '')
  if (recipe.ingredients.length > 0) {
    lines.push(`${hashes}# Ingredients`, '', ...recipe.ingredients.map(ingredientLine), '')
  }
  if (recipe.instructions) lines.push(`${hashes}# Instructions`, '', recipe.instructions, '')
  return lines
}

/**
 * Writes a recipe as markdown that reads well anywhere: YAML front matter for its details, then
 * its ingredients and instructions. Included recipes follow in their own sections, so the file
 * has everything needed to make the dish.
 */
export function recipeToMarkdown(recipe: MarkdownRecipe, included: MarkdownRecipe[] = []): string {
  const front: Record<string, unknown> = { title: recipe.title }
  if (recipe.servings !== null) front['servings'] = recipe.servings
  if (recipe.prepMinutes !== null) front['prep_minutes'] = recipe.prepMinutes
  if (recipe.cookMinutes !== null) front['cook_minutes'] = recipe.cookMinutes
  if (recipe.tags.length > 0) front['tags'] = recipe.tags
  if (recipe.includes.length > 0) front['includes'] = recipe.includes
  if (recipe.source) front['source'] = recipe.source
  front['recipebase'] = MARKDOWN_VERSION

  const lines = ['---', stringifyYaml(front).trimEnd(), '---', '', ...body(recipe, 1, [])]
  if (included.length > 0) {
    lines.push(`## ${INCLUDED_HEADING}`, '')
    for (const part of included) lines.push(...body(part, 3, detailLines(part)))
  }
  return `${lines.join('\n').trimEnd()}\n`
}

const FrontMatterSchema = z.object({
  title: z.union([z.string(), z.number()]).transform(String).optional().catch(undefined),
  servings: z.coerce.number().int().min(0).optional().catch(undefined),
  prep_minutes: z.coerce.number().int().min(0).optional().catch(undefined),
  cook_minutes: z.coerce.number().int().min(0).optional().catch(undefined),
  tags: z
    .union([z.array(z.coerce.string()), z.string().transform((s) => s.split(','))])
    .optional()
    .catch(undefined),
  source: z.coerce.string().optional().catch(undefined),
  includes: z
    .array(z.object({ title: z.coerce.string(), amount: z.coerce.number().positive().default(1) }))
    .optional()
    .catch(undefined)
})

/** Splits text into front matter and the rest. Files without front matter are fine too. */
function splitFrontMatter(text: string): { front: unknown; rest: string } {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) return { front: {}, rest: text }
  try {
    return { front: parseYaml(match[1]!) ?? {}, rest: match[2]! }
  } catch {
    throw new MarkdownError('The details at the top of the file could not be read')
  }
}

export class MarkdownError extends Error {}

interface Block {
  level: number
  title: string
  lines: string[]
}

/** Breaks markdown into heading sections. Text before the first heading goes in a level-0 block. */
function blocks(text: string): Block[] {
  const result: Block[] = [{ level: 0, title: '', lines: [] }]
  let fenced = false
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
    const heading = fenced ? null : line.match(/^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/)
    if (heading) result.push({ level: heading[1]!.length, title: heading[2]!, lines: [] })
    else result.at(-1)!.lines.push(line)
  }
  return result
}

const trimBlank = (lines: string[]): string => lines.join('\n').trim()

/** Reads "- 1 1/2 cups flour, sifted" into an ingredient. */
export function parseIngredient(text: string): IngredientInput {
  const comma = text.indexOf(', ')
  const main = comma === -1 ? text : text.slice(0, comma)
  const note = comma === -1 ? null : text.slice(comma + 2).trim() || null
  const line = parseIngredientLine(main)
  return { quantity: line.quantity, unit: line.unit, name: line.name, note }
}

const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/

function listItems(lines: string[]): string[] {
  return lines.flatMap((line) => {
    const match = line.match(LIST_ITEM)
    return match && match[1]!.trim() ? [match[1]!.trim()] : []
  })
}

/** Reads one recipe's blocks: the title block, then its "Ingredients" and "Instructions". */
function readRecipe(title: string, intro: string[], sections: Block[]): MarkdownRecipe {
  const recipe: MarkdownRecipe = {
    title,
    description: null,
    servings: null,
    prepMinutes: null,
    cookMinutes: null,
    source: null,
    tags: [],
    ingredients: [],
    instructions: null,
    includes: []
  }
  const descriptionLines: string[] = []
  for (const line of intro) {
    const detail = line.match(/^\s*[-*+]\s+(?:\*\*)?([A-Za-z ]+?):(?:\*\*)?\s+(.+)$/)
    const key = detail?.[1]!.toLowerCase()
    const value = detail?.[2]!.trim() ?? ''
    if (key === 'serves' || key === 'servings') recipe.servings = wholeNumber(value)
    else if (key === 'prep minutes' || key === 'prep') recipe.prepMinutes = wholeNumber(value)
    else if (key === 'cook minutes' || key === 'cook') recipe.cookMinutes = wholeNumber(value)
    else if (key === 'tags') recipe.tags = value.split(',').map((t) => t.trim())
    else if (key === 'source') recipe.source = value
    else if (key === 'includes') recipe.includes.push(includeRef(value))
    else descriptionLines.push(line)
  }
  recipe.description = trimBlank(descriptionLines) || null

  for (const [index, section] of sections.entries()) {
    const name = section.title.toLowerCase()
    // A section runs until the next heading at its level or above, so it keeps any subheadings.
    const end = sections.findIndex((next, j) => j > index && next.level <= section.level)
    const nested = sections.slice(index + 1, end === -1 ? undefined : end)
    const lines = [
      ...section.lines,
      ...nested.flatMap((b) => [`${'#'.repeat(b.level)} ${b.title}`, ...b.lines])
    ]
    if (/^ingredients?$/.test(name)) {
      recipe.ingredients.push(...listItems(lines).map(parseIngredient))
    } else if (/^(instructions|directions|method|steps|preparation)$/.test(name)) {
      recipe.instructions = trimBlank(lines) || null
    }
  }
  return recipe
}

function wholeNumber(text: string): number | null {
  const value = Number.parseInt(text, 10)
  return Number.isNaN(value) || value < 0 ? null : value
}

/** "Pie crust ×2" or "Pie crust x2" */
function includeRef(text: string): { title: string; amount: number } {
  const match = text.match(/^(.*?)\s+[×x](\d+(?:\.\d+)?)$/)
  return match ? { title: match[1]!, amount: Number(match[2]) } : { title: text, amount: 1 }
}

/**
 * Reads a recipe file: RecipeBase's own exports and simple recipes written by hand or in other
 * apps (a "# Title", then "## Ingredients" as a list and "## Instructions"). The first recipe
 * is the main one; any after an "Included recipes" heading are the recipes it includes.
 */
export function parseRecipeMarkdown(text: string): {
  recipe: MarkdownRecipe
  included: MarkdownRecipe[]
} {
  const { front, rest } = splitFrontMatter(text.replace(/^\uFEFF/, ''))
  const meta = FrontMatterSchema.safeParse(front)
  const details = meta.success ? meta.data : {}
  const all = blocks(rest)

  const titleIndex = all.findIndex((b) => b.level === 1)
  const titleBlock = titleIndex === -1 ? null : all[titleIndex]!
  const title = (details.title ?? titleBlock?.title ?? '').trim()
  if (!title) {
    throw new MarkdownError('This file has no recipe title (a line starting with "# ")')
  }

  const includedIndex = all.findIndex(
    (b, i) =>
      i > titleIndex && b.level <= 2 && b.title.toLowerCase() === INCLUDED_HEADING.toLowerCase()
  )
  const mainEnd = includedIndex === -1 ? all.length : includedIndex
  const mainBlocks = all.slice(titleIndex === -1 ? 0 : titleIndex + 1, mainEnd)
  const intro = titleBlock ? titleBlock.lines : all[0]!.lines

  const recipe = readRecipe(title, intro, mainBlocks)
  if (details.servings !== undefined) recipe.servings = details.servings
  if (details.prep_minutes !== undefined) recipe.prepMinutes = details.prep_minutes
  if (details.cook_minutes !== undefined) recipe.cookMinutes = details.cook_minutes
  if (details.tags) recipe.tags = details.tags.map((t) => t.trim()).filter(Boolean)
  if (details.source) recipe.source = details.source
  if (details.includes) recipe.includes = details.includes

  const included: MarkdownRecipe[] = []
  if (includedIndex !== -1) {
    const rest = all.slice(includedIndex + 1)
    const level = Math.min(...rest.map((b) => b.level))
    rest.forEach((b, i) => {
      if (b.level !== level) return
      const end = rest.findIndex((next, j) => j > i && next.level <= level)
      included.push(readRecipe(b.title, b.lines, rest.slice(i + 1, end === -1 ? undefined : end)))
    })
  }
  return { recipe, included }
}
