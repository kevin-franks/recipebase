import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from './App'
import { mockMatchMedia } from './test/setup'
import { axeViolations } from './test/axe'
import { THEME_STORAGE_KEY } from './lib/theme'
import { createFakeApi } from './test/fake-api'

describe('App', () => {
  it('opens on the recipes page with an empty state', async () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Recipes' })).toBeInTheDocument()
    expect(await screen.findByText('No recipes yet')).toBeInTheDocument()
  })

  it('navigates between every page', async () => {
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByText('Nothing to search yet')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Shopping lists' }))
    expect(screen.getByText('No shopping lists')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(await screen.findByTestId('app-version')).toHaveTextContent('0.1.0')
    await userEvent.click(screen.getByRole('button', { name: 'Recipes' }))
    expect(await screen.findByText('No recipes yet')).toBeInTheDocument()
  })

  it('opens a recipe from search results, and searches by a tag from a recipe', async () => {
    createFakeApi([
      { title: 'Lentil soup', tags: ['soup', 'vegan'] },
      { title: 'Chicken soup', tags: ['soup'] }
    ])
    render(<App />)
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search recipes' }), 'lentil')
    const results = await screen.findByRole('list', { name: 'Search results' })
    await waitFor(() => expect(within(results).getAllByRole('listitem')).toHaveLength(1))
    await userEvent.click(within(results).getByRole('button', { name: /Lentil soup/ }))

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Lentil soup' })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Recipes' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Show recipes tagged vegan' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Search' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /vegan/, pressed: true })).toBeInTheDocument()
    expect(await screen.findByText('1 recipe found')).toBeInTheDocument()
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
    await screen.findByText('No recipes yet')
    expect(await axeViolations(container)).toEqual([])
  })
})
