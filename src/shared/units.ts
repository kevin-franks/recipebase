import { formatQuantity } from './quantity'

/** Units that convert into each other. US and metric are kept apart, so lists use your units. */
export type Measure = 'us-volume' | 'metric-volume' | 'us-weight' | 'metric-weight'

interface KnownUnit {
  /** The short name lists show, such as "tbsp". */
  unit: string
  measure: Measure
  /** How many of the measure's smallest unit (tsp, ml, oz or g) this unit holds. */
  size: number
}

const MEASURED: [KnownUnit, string[]][] = [
  [{ unit: 'tsp', measure: 'us-volume', size: 1 }, ['tsp', 'tsps', 'teaspoon', 'teaspoons', 't']],
  [
    { unit: 'tbsp', measure: 'us-volume', size: 3 },
    ['tbsp', 'tbsps', 'tbs', 'tbl', 'tablespoon', 'tablespoons', 'T']
  ],
  [
    { unit: 'fl oz', measure: 'us-volume', size: 6 },
    ['fl oz', 'fl. oz', 'fluid ounce', 'fluid ounces']
  ],
  [{ unit: 'cup', measure: 'us-volume', size: 48 }, ['cup', 'cups', 'c']],
  [{ unit: 'pint', measure: 'us-volume', size: 96 }, ['pint', 'pints', 'pt', 'pts']],
  [{ unit: 'quart', measure: 'us-volume', size: 192 }, ['quart', 'quarts', 'qt', 'qts']],
  [{ unit: 'gallon', measure: 'us-volume', size: 768 }, ['gallon', 'gallons', 'gal']],
  [
    { unit: 'ml', measure: 'metric-volume', size: 1 },
    ['ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres']
  ],
  [{ unit: 'cl', measure: 'metric-volume', size: 10 }, ['cl', 'centiliter', 'centiliters']],
  [{ unit: 'dl', measure: 'metric-volume', size: 100 }, ['dl', 'deciliter', 'deciliters']],
  [
    { unit: 'l', measure: 'metric-volume', size: 1000 },
    ['l', 'liter', 'liters', 'litre', 'litres']
  ],
  [{ unit: 'oz', measure: 'us-weight', size: 1 }, ['oz', 'ounce', 'ounces']],
  [{ unit: 'lb', measure: 'us-weight', size: 16 }, ['lb', 'lbs', 'pound', 'pounds']],
  [
    { unit: 'g', measure: 'metric-weight', size: 1 },
    ['g', 'gr', 'gram', 'grams', 'gramme', 'grammes']
  ],
  [{ unit: 'kg', measure: 'metric-weight', size: 1000 }, ['kg', 'kgs', 'kilogram', 'kilograms']]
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
for (const [unit, aliases] of MEASURED) {
  for (const alias of aliases) BY_ALIAS.set(alias, unit)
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
  if (measured) return measured.measure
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

const CHOICES: Record<Measure, { unit: string; size: number; min: number }[]> = {
  'us-volume': [
    { unit: 'cup', size: 48, min: 1 / 4 },
    { unit: 'tbsp', size: 3, min: 1 },
    { unit: 'tsp', size: 1, min: 0 }
  ],
  'us-weight': [
    { unit: 'lb', size: 16, min: 1 },
    { unit: 'oz', size: 1, min: 0 }
  ],
  'metric-volume': [
    { unit: 'l', size: 1000, min: 1 },
    { unit: 'ml', size: 1, min: 0 }
  ],
  'metric-weight': [
    { unit: 'kg', size: 1000, min: 1 },
    { unit: 'g', size: 1, min: 0 }
  ]
}

/** Whether a quantity reads cleanly, as a whole number or a common fraction. */
function readsCleanly(quantity: number): boolean {
  return !formatQuantity(quantity).includes('.')
}

/**
 * Picks the clearest unit for an amount in a measure's smallest unit: 54 tsp → 1 1/8 cup,
 * 5 tsp → 1 2/3 tbsp, 24 oz → 1 1/2 lb, 1500 g → 1.5 kg.
 */
export function bestUnit(measure: Measure, amount: number): { quantity: number; unit: string } {
  const choices = CHOICES[measure]
  const metric = measure.startsWith('metric')
  for (const choice of choices) {
    const quantity = amount / choice.size
    if (quantity >= choice.min && (metric || readsCleanly(quantity))) {
      return { quantity, unit: choice.unit }
    }
  }
  const smallest = choices[choices.length - 1]!
  return { quantity: amount / smallest.size, unit: smallest.unit }
}
