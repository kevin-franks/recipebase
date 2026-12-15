/**
 * Turns what a person types into a safe FTS5 query: every word must match, and each word also
 * matches as a prefix so results appear while typing ("choc" finds "chocolate").
 * Returns null when there is nothing to search for.
 */
export function toFtsQuery(text: string): string | null {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu)
  if (!words) return null
  return words.map((word) => `"${word}"*`).join(' ')
}
