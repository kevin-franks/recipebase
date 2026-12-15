import { applyTheme, nextTheme, readStoredTheme, resolveTheme, THEME_STORAGE_KEY } from './theme'

const storage = (value: string | null) => ({
  getItem: (key: string) => (key === THEME_STORAGE_KEY ? value : null)
})

describe('theme helpers', () => {
  it('reads a saved theme and falls back to system', () => {
    expect(readStoredTheme(storage('dark'))).toBe('dark')
    expect(readStoredTheme(storage('light'))).toBe('light')
    expect(readStoredTheme(storage('purple'))).toBe('system')
    expect(readStoredTheme(storage(null))).toBe('system')
  })

  it('resolves system to the OS preference', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })

  it('applies the dark class and color scheme', () => {
    const root = document.createElement('html')
    applyTheme(root, 'dark')
    expect(root.classList.contains('dark')).toBe(true)
    expect(root.style.colorScheme).toBe('dark')
    applyTheme(root, 'light')
    expect(root.classList.contains('dark')).toBe(false)
    expect(root.style.colorScheme).toBe('light')
  })

  it('cycles light, dark, system', () => {
    expect(nextTheme('light')).toBe('dark')
    expect(nextTheme('dark')).toBe('system')
    expect(nextTheme('system')).toBe('light')
  })
})
