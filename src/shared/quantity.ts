const UNICODE_FRACTIONS: Record<string, number> = {
  '¼': 0.25,
  '½': 0.5,
  '¾': 0.75,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '⅛': 0.125
}

/**
 * Parses quantities people type in recipes: "2", "1.5", "1/2", "1 1/2", "1½" or "½".
 * Returns null for an empty value and NaN for text that is not a quantity.
 */
export function parseQuantity(text: string): number | null {
  const value = text.trim()
  if (value === '') return null

  const unicode = value.match(/^(\d+)?\s*([¼½¾⅓⅔⅛])$/)
  if (unicode) return Number(unicode[1] ?? 0) + (UNICODE_FRACTIONS[unicode[2]!] as number)

  const mixed = value.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/)
  if (mixed) {
    const denominator = Number(mixed[3])
    if (denominator === 0) return Number.NaN
    return Number(mixed[1] ?? 0) + Number(mixed[2]) / denominator
  }

  return /^\d*\.?\d+$/.test(value) ? Number(value) : Number.NaN
}

const FRACTIONS: [number, string][] = [
  [1 / 8, '1/8'],
  [1 / 4, '1/4'],
  [1 / 3, '1/3'],
  [3 / 8, '3/8'],
  [1 / 2, '1/2'],
  [5 / 8, '5/8'],
  [2 / 3, '2/3'],
  [3 / 4, '3/4'],
  [7 / 8, '7/8']
]

/** Formats a quantity the way a cook writes it: 1.5 → "1 1/2", 0.333… → "1/3". */
export function formatQuantity(quantity: number | null): string {
  if (quantity === null) return ''
  const whole = Math.floor(quantity)
  const rest = quantity - whole
  if (rest < 0.01) return String(whole)
  const fraction = FRACTIONS.find(([value]) => Math.abs(value - rest) < 0.01)
  if (!fraction) return String(Math.round(quantity * 100) / 100)
  return whole === 0 ? fraction[1] : `${whole} ${fraction[1]}`
}
