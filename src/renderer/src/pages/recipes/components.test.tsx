import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createFakeApi } from '@renderer/test/fake-api'
import { axeViolations } from '@renderer/test/axe'
import { listTitles } from './RecipeDetail'
import { RecipeForm } from './RecipeForm'
import { RecipesPage } from './RecipesPage'

const user = userEvent.setup()

const crust = {
  title: 'Pie crust',
  instructions: 'Rub the butter into the flour. Chill.',
  ingredients: [
    { quantity: 1.25, unit: 'cup', name: 'flour' },
    { quantity: 0.5, unit: 'cup', name: 'butter' }
  ]
}

const openRecipe = async (title: string) => {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${title}`) }))
  return screen.findByRole('heading', { level: 2, name: title })
}

describe('recipe components', () => {
  it('includes a recipe in a new one and shows sections with scaled amounts', async () => {
    const api = createFakeApi([crust])
    render(<RecipesPage />)
    await user.click(await screen.findByRole('button', { name: 'Add recipe' }))
    await user.type(screen.getByLabelText('Title'), 'Apple pie')
    await user.click(screen.getByRole('button', { name: 'Include a recipe' }))
    await user.selectOptions(await screen.findByLabelText('Included recipe 1'), 'Pie crust')
    await user.clear(screen.getByLabelText('Included recipe 1 amount'))
    await user.type(screen.getByLabelText('Included recipe 1 amount'), '2')
    await user.type(screen.getByLabelText('Ingredient 1 quantity'), '6')
    await user.type(screen.getByLabelText('Ingredient 1 name'), 'apples')
    await user.type(screen.getByLabelText('Instructions'), 'Fill, cover and bake.')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Apple pie' })).toBeInTheDocument()
    expect(api.recipes.create).toHaveBeenCalledWith(
      expect.objectContaining({ components: [{ recipeId: 1, amount: 2 }] })
    )
    expect(screen.getByRole('button', { name: 'Pie crust ×2' })).toBeInTheDocument()

    const ingredients = within(screen.getByRole('region', { name: 'Ingredients' }))
    expect(ingredients.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Pie crust×2',
      'Apple pie'
    ])
    expect(ingredients.getByText('2 1/2 cup')).toBeInTheDocument()
    expect(ingredients.getByText('1 cup')).toBeInTheDocument()

    const steps = within(screen.getByRole('region', { name: 'Instructions' }))
    expect(steps.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Pie crust×2Rub the butter into the flour. Chill.',
      'Apple pieFill, cover and bake.'
    ])
  })

  it('links between a recipe and the recipes it includes or is used in', async () => {
    createFakeApi([crust, { title: 'Pecan pie', components: [{ recipeId: 1 }] }])
    render(<RecipesPage />)
    await openRecipe('Pecan pie')
    await user.click(screen.getByRole('button', { name: 'Pie crust' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Pie crust' })).toBeInTheDocument()
    expect(screen.getByText('Used in')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pecan pie' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Pecan pie' })).toBeInTheDocument()
  })

  it('shows "Includes" on recipe cards', async () => {
    createFakeApi([crust, { title: 'Pecan pie', components: [{ recipeId: 1 }] }])
    render(<RecipesPage />)
    expect(await screen.findByText('Includes Pie crust')).toBeInTheDocument()
  })

  it('shows each section even when one has no ingredients or steps', async () => {
    createFakeApi([
      { title: 'Glaze' },
      { title: 'Bun', instructions: 'Bake.', components: [{ recipeId: 1 }] }
    ])
    render(<RecipesPage />)
    await openRecipe('Bun')
    const ingredients = within(screen.getByRole('region', { name: 'Ingredients' }))
    expect(ingredients.getByText('No ingredients listed.')).toBeInTheDocument()
    const steps = within(screen.getByRole('region', { name: 'Instructions' }))
    expect(steps.getAllByRole('listitem')).toHaveLength(1)
  })

  it('will not delete a recipe other recipes include, and says which', async () => {
    const api = createFakeApi([
      crust,
      { title: 'Apple pie', components: [{ recipeId: 1 }] },
      { title: 'Pecan pie', components: [{ recipeId: 1 }] }
    ])
    render(<RecipesPage />)
    await openRecipe('Pie crust')
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('dialog', { name: 'This recipe is used in other recipes' })
    expect(dialog).toHaveTextContent(
      '"Pie crust" is included in Apple pie and Pecan pie. Remove it from those recipes before deleting it.'
    )
    expect(within(dialog).queryByRole('button', { name: 'Delete recipe' })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'OK' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.recipes.delete).not.toHaveBeenCalled()
  })

  it('handles a recipe that became used after the page opened', async () => {
    const api = createFakeApi([crust])
    render(<RecipesPage />)
    await openRecipe('Pie crust')
    await act(() => api.recipes.create({ title: 'Tart', components: [{ recipeId: 1 }] }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Delete recipe' }))
    expect(
      await screen.findByRole('dialog', { name: 'This recipe is used in other recipes' })
    ).toHaveTextContent('is included in Tart. Remove it from that recipe before deleting it.')
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByRole('dialog', { name: 'Delete this recipe?' })).toBeInTheDocument()
  })

  it('checks included recipes in the form', async () => {
    createFakeApi([crust, { title: 'Glaze' }])
    render(<RecipeForm recipe={null} onSaved={vi.fn()} onCancel={vi.fn()} />)
    await user.type(screen.getByLabelText('Title'), 'Tart')
    await user.click(screen.getByRole('button', { name: 'Include a recipe' }))
    await user.click(screen.getByRole('button', { name: 'Include a recipe' }))
    await user.selectOptions(await screen.findByLabelText('Included recipe 2'), 'Glaze')
    await user.clear(screen.getByLabelText('Included recipe 2 amount'))
    await user.type(screen.getByLabelText('Included recipe 2 amount'), 'lots')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))
    expect(screen.getByText('Choose a recipe')).toBeInTheDocument()
    expect(screen.getByText('Use an amount like 1, 2 or 1/2 (up to 100)')).toBeInTheDocument()
    expect(screen.getByLabelText('Included recipe 1')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Included recipe 2 amount')).toHaveAttribute(
      'aria-invalid',
      'true'
    )

    await user.selectOptions(screen.getByLabelText('Included recipe 1'), 'Glaze')
    await user.clear(screen.getByLabelText('Included recipe 2 amount'))
    await user.type(screen.getByLabelText('Included recipe 2 amount'), '1/2')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))
    expect(screen.getByText('Each recipe can only be included once')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove included recipe 1' }))
    expect(screen.getAllByRole('combobox', { name: /Included recipe/ })).toHaveLength(1)
  })

  it('shows the reason when saving would make a loop', async () => {
    createFakeApi([crust, { title: 'Apple pie', components: [{ recipeId: 1 }] }])
    render(<RecipesPage />)
    await openRecipe('Pie crust')
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const picker = await screen.findByRole('button', { name: 'Include a recipe' })
    await user.click(picker)
    expect(
      within(screen.getByLabelText('Included recipe 1'))
        .getAllByRole('option')
        .map((o) => o.textContent)
    ).toEqual(['Choose a recipe…', 'Apple pie'])
    await user.selectOptions(screen.getByLabelText('Included recipe 1'), 'Apple pie')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '"Apple pie" already includes this recipe, so including it here would make a loop'
    )
  })

  it('still works if the list of recipes cannot be loaded, and ignores a late one', async () => {
    const api = createFakeApi([crust])
    api.recipes.list.mockRejectedValueOnce(new Error('boom'))
    const { unmount } = render(<RecipeForm recipe={null} onSaved={vi.fn()} onCancel={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Include a recipe' }))
    expect(within(screen.getByLabelText('Included recipe 1')).getAllByRole('option')).toHaveLength(
      1
    )
    unmount()

    let resolve!: (v: []) => void
    api.recipes.list.mockReturnValueOnce(new Promise((r) => (resolve = r)))
    render(<RecipeForm recipe={null} onSaved={vi.fn()} onCancel={vi.fn()} />).unmount()
    await act(async () => resolve([]))
  })

  it('has no accessibility violations with sections and the picker', async () => {
    createFakeApi([
      crust,
      { title: 'Apple pie', instructions: 'Bake.', components: [{ recipeId: 1, amount: 2 }] }
    ])
    const { container } = render(<RecipesPage />)
    await openRecipe('Apple pie')
    expect(await axeViolations(container)).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await screen.findByDisplayValue('Pie crust')
    expect(await axeViolations(container)).toEqual([])
  })
})

describe('listTitles', () => {
  it('joins names the way a sentence does', () => {
    expect(listTitles([])).toBe('')
    expect(listTitles(['A'])).toBe('A')
    expect(listTitles(['A', 'B'])).toBe('A and B')
    expect(listTitles(['A', 'B', 'C'])).toBe('A, B and C')
  })
})
