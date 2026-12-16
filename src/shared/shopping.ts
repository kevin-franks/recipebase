import { z } from 'zod'
import { formatQuantity, parseQuantity } from './quantity'
import {
  bestUnit,
  convertAmount,
  isKnownUnit,
  measuredUnit,
  singular,
  unitKey,
  type Kind,
  type UnitSystem
} from './units'

export const AISLES = [
  'Produce',
  'Meat & fish',
  'Dairy & eggs',
  'Bakery',
  'Baking',
  'Pantry',
  'Spices',
  'Frozen',
  'Other'
] as const

export type Aisle = (typeof AISLES)[number]

/** Two-word names whose aisle differs from their last word's, checked first. */
const PHRASES: [string, Aisle][] = [
  ['black pepper', 'Spices'],
  ['white pepper', 'Spices'],
  ['bell pepper', 'Produce'],
  ['chili pepper', 'Produce'],
  ['chili powder', 'Spices'],
  ['garlic powder', 'Spices'],
  ['onion powder', 'Spices'],
  ['baking powder', 'Baking'],
  ['baking soda', 'Baking'],
  ['peanut butter', 'Pantry'],
  ['coconut milk', 'Pantry'],
  ['chicken breast', 'Meat & fish'],
  ['chicken thigh', 'Meat & fish'],
  ['sweet potato', 'Produce'],
  ['ice cream', 'Frozen'],
  ['garlic clove', 'Produce']
]

const words = (text: string) => (text === '' ? [] : text.split(' '))

const WORDS: Record<Aisle, string[]> = {
  Produce: words(
    'apple avocado banana basil berry blueberry broccoli cabbage carrot cauliflower celery cilantro cucumber garlic ginger grape herb kale leek lemon lettuce lime mango mint mushroom onion orange parsley peach pear potato raspberry rosemary scallion shallot spinach squash strawberry tomato zucchini'
  ),
  'Meat & fish': words(
    'bacon beef chicken chorizo cod fish ham lamb mince pork prawn salmon sausage shrimp steak turkey'
  ),
  'Dairy & eggs': words(
    'butter buttermilk cheddar cheese cream egg feta milk mozzarella parmesan ricotta yogurt yoghurt yolk'
  ),
  Bakery: words('bagel baguette bread bun pita roll tortilla'),
  Baking: words('chocolate cocoa cornstarch flour honey molasses sugar syrup vanilla yeast'),
  Pantry: words(
    'almond bean broth cashew chickpea lentil mustard noodle oat oil pasta pecan peanut rice sauce spaghetti stock vinegar walnut'
  ),
  Spices: words(
    'cardamom cinnamon clove coriander cumin nutmeg oregano paprika pepper salt spice thyme turmeric'
  ),
  Frozen: words('frozen'),
  Other: words('')
}

const AISLE_BY_WORD = new Map<string, Aisle>()
for (const aisle of AISLES) for (const word of WORDS[aisle]) AISLE_BY_WORD.set(word, aisle)

/** Words of a name in their matching form: lowercase and singular. */
function nameWords(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(singular)
}

/** Words that describe how an ingredient is prepared, not what to buy. */
const PREPARATION = new Set(
  'chopped cold diced fresh freshly grated large medium melted minced ripe shredded sliced small softened'.split(
    ' '
  )
)

/**
 * The form of a name used for matching: "Tomatoes " and "tomato" are the same item, and so are
 * "cold butter" and "butter".
 */
export function nameKey(name: string): string {
  const words = nameWords(name)
  const kept = words.filter((word) => !PREPARATION.has(word))
  return (kept.length > 0 ? kept : words).join(' ')
}

/** Water from the tap needs no shopping, so recipes don't add it to lists. */
export function isTapWater(name: string): boolean {
  return /^(?:(?:ice|hot|warm|boiling|tap|lukewarm)\s+)?water$/.test(nameKey(name))
}

/**
 * Guesses the store aisle for an ingredient. The last word usually names the thing itself
 * ("apple cider vinegar" is vinegar), so it is checked first, then the other words.
 */
export function aisleFor(name: string): Aisle {
  const words = nameWords(name)
  if (words.includes('frozen')) return 'Frozen'
  const joined = words.join(' ')
  const phrase = PHRASES.find(([text]) => ` ${joined} `.includes(` ${text} `))
  if (phrase) return phrase[1]
  for (const word of [...words].reverse()) {
    const aisle = AISLE_BY_WORD.get(word)
    if (aisle) return aisle
  }
  return 'Other'
}

export interface ParsedLine {
  quantity: number | null
  unit: string | null
  name: string
}

/** Reads a typed line such as "2 cups milk", "1 1/2 lb beef", "3 eggs" or "salt". */
export function parseIngredientLine(text: string): ParsedLine {
  let words = text.trim().split(/\s+/).filter(Boolean)
  let quantity: number | null = null
  for (const count of [2, 1]) {
    const value = parseQuantity(words.slice(0, count).join(' '))
    if (count <= words.length - 1 && value !== null && !Number.isNaN(value) && value > 0) {
      quantity = value
      words = words.slice(count)
      break
    }
  }
  let unit: string | null = null
  for (const count of [2, 1]) {
    const candidate = words.slice(0, count).join(' ')
    if (count <= words.length - 1 && isKnownUnit(candidate)) {
      unit = candidate
      words = words.slice(count)
      break
    }
  }
  if (unit !== null && words[0]?.toLowerCase() === 'of' && words.length > 1) words = words.slice(1)
  return { quantity, unit, name: words.join(' ') }
}

/** One ingredient going into a list, and the recipe it came from (if any). */
export interface ListEntry {
  quantity: number | null
  unit: string | null
  name: string
  sources: string[]
}

export interface MergedItem extends ListEntry {
  aisle: Aisle
}

interface Group {
  name: string
  names: string[]
  kind: Kind | null
  units: string[]
  /** In ml or g when `kind` is set, else in the item's own unit. */
  total: number | null
  /** Whether any amount came from the other unit system and was converted. */
  converted: boolean
  sources: string[]
}

/**
 * Combines ingredients into shopping list items. Matching names merge when their units can be
 * added: the same unit, or units of one kind such as tbsp, cups and ml. Amounts are shown in the
 * clearest unit of `system`. Items come out grouped by aisle, in the order they were first seen.
 */
export function mergeEntries(entries: ListEntry[], system: UnitSystem = 'us'): MergedItem[] {
  const groups = new Map<string, Group>()
  for (const entry of entries) {
    const key = `${nameKey(entry.name)}|${unitKey(entry.unit)}`
    const measured = entry.unit === null ? null : measuredUnit(entry.unit)
    const amount = entry.quantity === null ? null : entry.quantity * (measured ? measured.size : 1)
    const converted = measured !== null && amount !== null && measured.system !== system
    const unit = entry.unit === null ? null : (measured?.unit ?? entry.unit.trim())
    const group = groups.get(key)
    if (!group) {
      groups.set(key, {
        name: entry.name.trim(),
        names: [entry.name.trim()],
        kind: measured?.kind ?? null,
        units: unit === null ? [] : [unit],
        total: amount,
        converted,
        sources: [...entry.sources]
      })
      continue
    }
    group.names.push(entry.name.trim())
    if (unit !== null) group.units.push(unit)
    if (amount !== null) group.total = (group.total ?? 0) + amount
    group.converted ||= converted
    for (const source of entry.sources) {
      if (!group.sources.includes(source)) group.sources.push(source)
    }
  }

  const items = [...groups.values()].map((group): MergedItem => {
    let quantity = group.total
    let unit = group.units.length > 0 ? pickSpelling(group.units, quantity) : null
    if (group.kind && group.total !== null) {
      ;({ quantity, unit } = bestUnit(group.kind, system, group.total, group.converted))
    }
    return {
      name: pickSpelling(group.names, quantity),
      quantity,
      unit,
      sources: group.sources,
      aisle: aisleFor(group.name)
    }
  })
  return AISLES.flatMap((aisle) => items.filter((item) => item.aisle === aisle))
}

function isPlural(text: string): boolean {
  const last = text.trim().toLowerCase().split(/\s+/).pop()!
  return singular(last) !== last
}

/**
 * Picks how to show a merged name or unit: a plural someone wrote ("apples", "cans") when there
 * is more than one, and the plainest wording ("butter" over "cold butter").
 */
function pickSpelling(spellings: string[], quantity: number | null): string {
  const plurals = spellings.filter(isPlural)
  const many = quantity === null || quantity > 1
  const choices = many && plurals.length > 0 ? plurals : spellings
  const length = (text: string) => text.split(/\s+/).length
  return choices.reduce((best, next) => (length(next) < length(best) ? next : best))
}

/** "1 1/2 cups", "2 tbsp", "3": the amount part of a list line. */
export function formatAmount(quantity: number | null, unit: string | null): string {
  const amount = formatQuantity(quantity)
  if (unit === null) return amount
  const shown = unit === 'cup' && quantity !== null && quantity > 1 ? 'cups' : unit
  return amount === '' ? shown : `${amount} ${shown}`
}

export const ListNameSchema = z
  .string()
  .trim()
  .min(1, 'Give the list a name')
  .max(100, 'List names can be up to 100 characters')

export const ListRecipeInputSchema = z.object({
  recipeId: z.number().int().positive(),
  /** How many times to make the recipe: 2 doubles it, 0.5 halves it. */
  scale: z.number().positive().max(100).default(1)
})

const ListRecipesSchema = z
  .array(ListRecipeInputSchema)
  .max(50, 'A list can be made from up to 50 recipes')
  .refine(
    (recipes) => new Set(recipes.map((r) => r.recipeId)).size === recipes.length,
    'Each recipe can only be added once'
  )

export const ShoppingListInputSchema = z.object({
  name: ListNameSchema,
  recipes: ListRecipesSchema.default([])
})

export const AddRecipesSchema = ListRecipesSchema.refine((r) => r.length > 0, 'Pick a recipe')

export const ItemTextSchema = z
  .string()
  .trim()
  .min(1, 'Type an item to add')
  .max(200, 'Items can be up to 200 characters')

export const ListIdSchema = z.number().int().positive()

export type ListRecipeInput = z.input<typeof ListRecipeInputSchema>
export type ShoppingListInput = z.input<typeof ShoppingListInputSchema>

export interface ShoppingItem {
  id: number
  name: string
  quantity: number | null
  unit: string | null
  aisle: Aisle
  checked: boolean
  sources: string[]
}

export interface ListRecipe {
  /** Null once the recipe has been deleted; the list keeps its title. */
  recipeId: number | null
  title: string
  scale: number
}

export interface ShoppingList {
  id: number
  name: string
  recipes: ListRecipe[]
  items: ShoppingItem[]
  createdAt: string
  updatedAt: string
}

export interface ShoppingListSummary {
  id: number
  name: string
  recipes: string[]
  itemCount: number
  checkedCount: number
  updatedAt: string
}

/** The list as markdown checkboxes, for copying into notes or a message. */
export function listToText(list: ShoppingList, system: UnitSystem = 'us'): string {
  const lines = [`# ${list.name}`]
  if (list.recipes.length > 0) {
    lines.push('', `For: ${list.recipes.map((r) => recipeLabel(r)).join(', ')}`)
  }
  for (const aisle of AISLES) {
    const items = list.items.filter((item) => item.aisle === aisle)
    if (items.length === 0) continue
    lines.push('', `## ${aisle}`, '')
    for (const item of items) {
      lines.push(`- [${item.checked ? 'x' : ' '}] ${itemLabel(item, system)}`)
    }
  }
  return `${lines.join('\n')}\n`
}

/** "2 cups flour", or "480 ml flour" in metric. */
export function itemLabel(
  item: Pick<ShoppingItem, 'quantity' | 'unit' | 'name'>,
  system: UnitSystem = 'us'
): string {
  const { quantity, unit } = convertAmount(item.quantity, item.unit, system)
  const amount = formatAmount(quantity, unit)
  return amount === '' ? item.name : `${amount} ${item.name}`
}

/** "Apple pie ×2" */
export function recipeLabel(recipe: Pick<ListRecipe, 'title' | 'scale'>): string {
  return recipe.scale === 1 ? recipe.title : `${recipe.title} ×${formatQuantity(recipe.scale)}`
}
