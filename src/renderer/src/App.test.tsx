import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from './App'
import { mockMatchMedia } from './test/setup'
import { axeViolations } from './test/axe'
import { THEME_STORAGE_KEY } from './lib/theme'

beforeEach(() => {
  window.api = {
    getAppInfo: vi
      .fn()
      .mockResolvedValue({ name: 'RecipeBase', version: '0.1.0', platform: 'darwin' })
  }
})

describe('App', () => {
  it('opens on the recipes page with an empty state', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Recipes' })).toBeInTheDocument()
    expect(screen.getByText('No recipes yet')).toBeInTheDocument()
  })

  it('navigates between every page', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(screen.getByText('Search by tag')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Shopping lists' }))
    expect(screen.getByText('No shopping lists')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(await screen.findByTestId('app-version')).toHaveTextContent('0.1.0')
    await userEvent.click(screen.getByRole('button', { name: 'Recipes' }))
    expect(screen.getByText('No recipes yet')).toBeInTheDocument()
  })

  it('follows the OS theme by default and reacts when it changes', () => {
    const os = mockMatchMedia(true)
    const { unmount } = render(<App />)
    expect(document.documentElement).toHaveClass('dark')
    act(() => os.emit(false))
    expect(document.documentElement).not.toHaveClass('dark')
    unmount()
    expect(os.media.removeEventListener).toHaveBeenCalled()
  })

  it('remembers the theme the user picks', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: /Switch to Light/ }))
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    await userEvent.click(screen.getByRole('button', { name: /Switch to Dark/ }))
    expect(document.documentElement).toHaveClass('dark')
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
  })

  it('has no accessibility violations', async () => {
    const { container } = render(<App />)
    expect(await axeViolations(container)).toEqual([])
  })
})
