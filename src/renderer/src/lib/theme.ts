export type Theme = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'recipebase.theme'
const THEMES: readonly Theme[] = ['light', 'dark', 'system']

export function readStoredTheme(storage: Pick<Storage, 'getItem'>): Theme {
  const value = storage.getItem(THEME_STORAGE_KEY)
  return THEMES.includes(value as Theme) ? (value as Theme) : 'system'
}

export function resolveTheme(theme: Theme, prefersDark: boolean): ResolvedTheme {
  if (theme === 'system') return prefersDark ? 'dark' : 'light'
  return theme
}

export function applyTheme(root: HTMLElement, resolved: ResolvedTheme): void {
  root.classList.toggle('dark', resolved === 'dark')
  root.style.colorScheme = resolved
}

export function nextTheme(theme: Theme): Theme {
  const index = THEMES.indexOf(theme)
  return THEMES[(index + 1) % THEMES.length] as Theme
}
