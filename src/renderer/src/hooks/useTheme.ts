import { useCallback, useEffect, useState } from 'react'
import {
  applyTheme,
  readStoredTheme,
  resolveTheme,
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type Theme
} from '@renderer/lib/theme'

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function useTheme(): {
  theme: Theme
  resolved: ResolvedTheme
  setTheme: (theme: Theme) => void
} {
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme(window.localStorage))
  const [prefersDark, setPrefersDark] = useState(() => window.matchMedia(DARK_QUERY).matches)
  const resolved = resolveTheme(theme, prefersDark)

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY)
    const onChange = (event: MediaQueryListEvent): void => setPrefersDark(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    applyTheme(document.documentElement, resolved)
  }, [resolved])

  const setTheme = useCallback((next: Theme) => {
    window.localStorage.setItem(THEME_STORAGE_KEY, next)
    setThemeState(next)
  }, [])

  return { theme, resolved, setTheme }
}
