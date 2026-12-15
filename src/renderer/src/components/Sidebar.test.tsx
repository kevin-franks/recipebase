import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Sidebar } from './Sidebar'

describe('Sidebar', () => {
  it('marks the current page and navigates on click', async () => {
    const onNavigate = vi.fn()
    render(
      <Sidebar current="recipes" onNavigate={onNavigate} theme="light" onThemeChange={vi.fn()} />
    )
    expect(screen.getByRole('button', { name: 'Recipes' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Search' })).not.toHaveAttribute('aria-current')
    await userEvent.click(screen.getByRole('button', { name: 'Shopping lists' }))
    expect(onNavigate).toHaveBeenCalledWith('shopping')
  })
})
