import { z } from 'zod'
import { formatQuantity } from './quantity'

export const UnitSystemSchema = z.enum(['us', 'metric'])

/** US cups and ounces (the default), or metric millilitres and grams. */
export type UnitSystem = z.infer<typeof UnitSystemSchema>

/** What a unit measures. Units of one kind convert into each other. */
export type Kind = 'volume' | 'weight'

interface KnownUnit {
  /** The short name lists show, such as "tbsp". */
  unit: string
  kind: Kind
  system: UnitSystem
  /** How many millilitres (volume) or grams (weight) this unit holds. */
  size: number
}

// Kitchen sizes: 1 tsp is 5 ml and 1 cup 240 ml, the way cookbooks convert, so amounts stay round.
const OUNCE = 28.349523125
const POUND = 453.59237

const MEASURED: [Omit<KnownUnit, 'kind' | 'system'>, Kind, UnitSystem, string[]][] = [
  [{ unit: 'tsp', size: 5 }, 'volume', 'us', ['tsp', 'tsps', 'teaspoon', 'teaspoons', 't']],
  [
    { unit: 'tbsp', size: 15 },
    'volume',
    'us',
    ['tbsp', 'tbsps', 'tbs', 'tbl', 'tablespoon', 'tablespoons', 'T']
  ],
  [{ unit: 'fl oz', size: 30 }, 'volume', 'us', ['fl oz', 'fl. oz', 'fluid ounce', 'fluid ounces']],
  [{ unit: 'cup', size: 240 }, 'volume', 'us', ['cup', 'cups', 'c']],
  [{ unit: 'pint', size: 480 }, 'volume', 'us', ['pint', 'pints', 'pt', 'pts']],
  [{ unit: 'quart', size: 960 }, 'volume', 'us', ['quart', 'quarts', 'qt', 'qts']],
  [{ unit: 'gallon', size: 3840 }, 'volume', 'us', ['gallon', 'gallons', 'gal']],
  [
    { unit: 'ml', size: 1 },
    'volume',
    'metric',
    ['ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres']
  ],
  [{ unit: 'cl', size: 10 }, 'volume', 'metric', ['cl', 'centiliter', 'centiliters']],
  [{ unit: 'dl', size: 100 }, 'volume', 'metric', ['dl', 'deciliter', 'deciliters']],
  [{ unit: 'l', size: 1000 }, 'volume', 'metric', ['l', 'liter', 'liters', 'litre', 'litres']],
  [{ unit: 'oz', size: OUNCE }, 'weight', 'us', ['oz', 'ounce', 'ounces']],
  [{ unit: 'lb', size: POUND }, 'weight', 'us', ['lb', 'lbs', 'pound', 'pounds']],
  [{ unit: 'g', size: 1 }, 'weight', 'metric', ['g', 'gr', 'gram', 'grams', 'gramme', 'grammes']],
  [{ unit: 'kg', size: 1000 }, 'weight', 'metric', ['kg', 'kgs', 'kilogram', 'kilograms']]
]

/** Countable units people use in recipes; they merge by name but don't convert. */
const COUNTED = [
  'bag',
  'bottle',
  'box',
  'bunch',
  'can',
  'clove',
  'dash',
  'handful',
  'head',
  'jar',
  'package',
  'packet',
  'piece',
  'pinch',
  'pkg',
  'slice',
  'sprig',
  'stalk',
  'stick'
]

const BY_ALIAS = new Map<string, KnownUnit>()
for (const [unit, kind, system, aliases] of MEASURED) {
  for (const alias of aliases) BY_ALIAS.set(alias, { ...unit, kind, system })
}

function cleanUnit(unit: string): string {
  return unit.trim().replace(/\.$/, '').replace(/\s+/g, ' ')
}

/** Finds a measured unit. "T" (tablespoon) and "t" (teaspoon) are told apart by case. */
export function measuredUnit(unit: string): KnownUnit | null {
  const cleaned = cleanUnit(unit)
  return BY_ALIAS.get(cleaned) ?? BY_ALIAS.get(cleaned.toLowerCase()) ?? null
}

/** The form of a unit used for matching: "Cans" and "can" are the same unit. */
export function unitKey(unit: string | null): string {
  if (unit === null || unit.trim() === '') return ''
  const measured = measuredUnit(unit)
  if (measured) return measured.kind
  return singular(cleanUnit(unit).toLowerCase())
}

/** Whether a word is a unit this app recognizes, for reading lines like "2 cans beans". */
export function isKnownUnit(word: string): boolean {
  if (measuredUnit(word)) return true
  return COUNTED.includes(singular(cleanUnit(word).toLowerCase()))
}

const NOT_PLURAL = new Set([
  'asparagus',
  'couscous',
  'hummus',
  'molasses',
  'swiss',
  'citrus',
  'grits',
  'bass',
  'glass',
  'hibiscus',
  'octopus',
  'series',
  'species'
])

/** A rough singular for matching ingredient names: "tomatoes" and "tomato" are one item. */
export function singular(word: string): string {
  if (NOT_PLURAL.has(word) || word.length < 4) return word
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`
  if (word.endsWith('oes')) return word.slice(0, -2)
  if (/(?:ches|shes|sses|xes|zes)$/.test(word)) return word.slice(0, -2)
  if (word.endsWith('s') && !/(?:ss|us|is)$/.test(word)) return word.slice(0, -1)
  return word
}

const CHOICES: Record<UnitSystem, Record<Kind, { unit: string; size: number; min: number }[]>> = {
  us: {
    volume: [
      { unit: 'cup', size: 240, min: 1 / 4 },
      { unit: 'tbsp', size: 15, min: 1 },
      { unit: 'tsp', size: 5, min: 0 }
    ],
    weight: [
      { unit: 'lb', size: POUND, min: 1 },
      { unit: 'oz', size: OUNCE, min: 0 }
    ]
  },
  metric: {
    volume: [
      { unit: 'l', size: 1000, min: 1 },
      { unit: 'ml', size: 1, min: 0 }
    ],
    weight: [
      { unit: 'kg', size: 1000, min: 1 },
      { unit: 'g', size: 1, min: 0 }
    ]
  }
}

/** Whether a quantity reads cleanly, as a whole number or a common fraction. */
function readsCleanly(quantity: number): boolean {
  return !formatQuantity(quantity).includes('.')
}

/** The steps a converted US amount is rounded to: eighths of a cup, half tablespoons, … */
const US_STEPS: Record<string, number> = { cup: 8, tbsp: 2, tsp: 4, lb: 4, oz: 2 }

/** Rounds a converted US amount to what a cook would measure. */
function roundUs(quantity: number, unit: string): number {
  const steps = US_STEPS[unit]!
  return Math.round(quantity * steps) / steps
}

/** Rounds a converted metric amount: whole ml or g, and two decimals of l or kg. */
function roundMetric(quantity: number, unit: string): number {
  if (unit === 'l' || unit === 'kg') return Math.round(quantity * 100) / 100
  return quantity >= 10 ? Math.round(quantity) : Math.round(quantity * 10) / 10
}

/**
 * Picks the clearest unit for an amount in ml or g: 270 ml → 1 1/8 cup, 25 ml → 1 2/3 tbsp,
 * 680 g → 1 1/2 lb, 1500 g → 1.5 kg. `converted` amounts came from the other system, so they
 * are rounded to what a cook would measure: 250 ml → 1 cup, 227 g → 8 oz.
 */
export function bestUnit(
  kind: Kind,
  system: UnitSystem,
  amount: number,
  converted = false
): { quantity: number; unit: string } {
  const choices = CHOICES[system][kind]
  if (system === 'metric') {
    const choice = choices.find((c) => amount / c.size >= c.min)!
    const quantity = amount / choice.size
    return {
      quantity: converted ? roundMetric(quantity, choice.unit) : quantity,
      unit: choice.unit
    }
  }
  for (const choice of choices) {
    const exact = amount / choice.size
    const quantity = converted ? roundUs(exact, choice.unit) : exact
    const close = Math.abs(quantity - exact) <= exact * 0.05
    if (quantity > 0 && quantity >= choice.min && close && readsCleanly(quantity)) {
      return { quantity, unit: choice.unit }
    }
  }
  const smallest = choices[choices.length - 1]!
  return { quantity: amount / smallest.size, unit: smallest.unit }
}

/**
 * Shows a measured amount in the chosen system: "1 cup" stays as written for US, and becomes
 * "240 ml" for metric. Units that don't convert, amounts already in the system, and amounts
 * too small to measure in US units (2 g of yeast) are kept as written.
 */
export function convertAmount(
  quantity: number | null,
  unit: string | null,
  system: UnitSystem
): { quantity: number | null; unit: string | null } {
  const measured = unit === null ? null : measuredUnit(unit)
  if (quantity === null || !measured || measured.system === system) return { quantity, unit }
  const converted = bestUnit(measured.kind, system, quantity * measured.size, true)
  // Too small to measure in the other system, such as 2 g of yeast in ounces: keep it as written.
  return system === 'metric' || readsCleanly(converted.quantity) ? converted : { quantity, unit }
}
