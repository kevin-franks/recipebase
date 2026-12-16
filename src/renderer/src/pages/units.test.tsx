import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@renderer/App'
import { createFakeApi } from '@renderer/test/fake-api'
import { SettingsPage } from './SettingsPage'

const user = userEvent.setup()

const nav = (name: string) =>
  within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name })

const crust = {
  title: 'Pie crust',
  ingredients: [
    { quantity: 1.25, unit: 'cup', name: 'flour' },
    { quantity: 8, unit: 'oz', name: 'butter' },
    { quantity: 2, unit: 'g', name: 'salt' },
    { quantity: 1, name: 'egg' }
  ]
}

describe('units setting', () => {
  it('uses US units by default and switches recipes and lists to metric', async () => {
    const api = createFakeApi([crust])
    await api.shopping.create({ name: 'Baking', recipes: [{ recipeId: 1 }] })
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /^Pie crust/ }))
    const ingredients = () => within(screen.getByRole('region', { name: 'Ingredients' }))
    expect(await ingredients().findByText('1 1/4 cup')).toBeInTheDocument()
    expect(ingredients().getByText('8 oz')).toBeInTheDocument()
    expect(ingredients().getByText('2 g')).toBeInTheDocument()

    await user.click(nav('Settings'))
    expect(screen.getByRole('radio', { name: /^US/ })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: /^Metric/ }))
    expect(screen.getByRole('radio', { name: /^Metric/ })).toBeChecked()
    expect(api.settings.update).toHaveBeenCalledWith({ units: 'metric' })

    await user.click(nav('Recipes'))
    await user.click(await screen.findByRole('button', { name: /^Pie crust/ }))
    expect(await ingredients().findByText('300 ml')).toBeInTheDocument()
    expect(ingredients().getByText('227 g')).toBeInTheDocument()
    expect(ingredients().getByText('2 g')).toBeInTheDocument()
    expect(ingredients().getByText('1')).toBeInTheDocument()

    // A list made in US units shows metric too, and new items merge in metric.
    await user.click(nav('Shopping lists'))
    await user.click(await screen.findByRole('button', { name: /^Baking/ }))
    expect(await screen.findByText('300 ml flour')).toBeInTheDocument()
    expect(screen.getByText('227 g butter')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Add an item'), '100 g butter{Enter}')
    expect(await screen.findByText('327 g butter')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(api.copyText.mock.calls[0]![0]).toContain('- [ ] 300 ml flour')
  })

  it('remembers the choice the next time the app opens', async () => {
    const api = createFakeApi([crust])
    await api.settings.update({ units: 'metric' })
    render(<App />)
    await user.click(nav('Settings'))
    expect(await screen.findByRole('radio', { name: /^Metric/ })).toBeChecked()
  })

  it('says so when the choice cannot be saved', async () => {
    const api = createFakeApi()
    render(<App />)
    await user.click(nav('Settings'))
    api.settings.update.mockRejectedValueOnce(new Error('disk full'))
    await user.click(screen.getByRole('radio', { name: /^Metric/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Your choice could not be saved.')
    expect(screen.getByRole('radio', { name: /^US/ })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: /^Metric/ }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /^Metric/ })).toBeChecked()
  })

  it('keeps US units when settings cannot be read', async () => {
    const api = createFakeApi()
    api.settings.get.mockRejectedValueOnce(new Error('boom'))
    render(<App />)
    await user.click(nav('Settings'))
    expect(screen.getByRole('radio', { name: /^US/ })).toBeChecked()
  })

  it('ignores settings that arrive after the app closes', async () => {
    const api = createFakeApi()
    let resolve!: (value: { units: 'metric' }) => void
    api.settings.get.mockReturnValueOnce(new Promise((r) => (resolve = r)))
    const { unmount } = render(<App />)
    unmount()
    resolve({ units: 'metric' })
    await Promise.resolve()
  })

  it('shows US units on its own, outside the app', async () => {
    createFakeApi()
    render(<SettingsPage />)
    await user.click(screen.getByRole('radio', { name: /^Metric/ }))
    expect(screen.getByRole('radio', { name: /^US/ })).toBeChecked()
  })
})
