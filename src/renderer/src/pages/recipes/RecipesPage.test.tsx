import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createFakeApi } from '@renderer/test/fake-api'
import { axeViolations } from '@renderer/test/axe'
import { RecipesPage } from './RecipesPage'

const user = userEvent.setup()

describe('RecipesPage', () => {
  it('adds a recipe with ingredients and shows it', async () => {
    const api = createFakeApi()
    render(<RecipesPage />)
    await user.click(await screen.findByRole('button', { name: 'Add recipe' }))

    await user.type(screen.getByLabelText('Title'), 'Pancakes')
    await user.type(screen.getByLabelText('Description'), 'Fluffy and quick')
    await user.type(screen.getByLabelText('Servings'), '4')
    await user.type(screen.getByLabelText('Cook (minutes)'), '75')
    await user.type(screen.getByLabelText('Ingredient 1 quantity'), '1 1/2')
    await user.type(screen.getByLabelText('Ingredient 1 unit'), 'cup')
    await user.type(screen.getByLabelText('Ingredient 1 name'), 'flour')
    await user.click(screen.getByRole('button', { name: 'Add ingredient' }))
    await user.type(screen.getByLabelText('Ingredient 2 name'), 'salt')
    await user.type(screen.getByLabelText('Ingredient 2 note'), 'a pinch')
    await user.type(screen.getByLabelText('Instructions'), 'Mix and cook.')
    await user.type(screen.getByLabelText('Source'), 'Grandma')
    await user.type(screen.getByRole('combobox', { name: 'Tags' }), 'Breakfast{Enter}weekend,')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Pancakes' })).toBeInTheDocument()
    expect(screen.getByText('Serves 4 · Cook 1 hr 15 min')).toBeInTheDocument()
    const ingredients = within(screen.getByRole('region', { name: 'Ingredients' }))
    expect(ingredients.getByText('1 1/2 cup')).toBeInTheDocument()
    expect(ingredients.getByText('flour')).toBeInTheDocument()
    expect(ingredients.getByText(', a pinch')).toBeInTheDocument()
    expect(screen.getByText('Mix and cook.')).toBeInTheDocument()
    expect(screen.getByText('Fluffy and quick')).toBeInTheDocument()
    expect(screen.getByText('Source: Grandma')).toBeInTheDocument()
    expect(
      within(screen.getByRole('list', { name: 'Tags' }))
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual(['breakfast', 'weekend'])
    expect(api.recipes.create).toHaveBeenCalledTimes(1)
  })

  it('lists recipes and opens one', async () => {
    createFakeApi([
      {
        title: 'Soup',
        description: 'Warming',
        servings: 2,
        prepMinutes: 5,
        ingredients: [{ name: 'water' }]
      },
      { title: 'Bread', ingredients: [{ name: 'flour' }, { name: 'yeast' }], tags: ['baking'] }
    ])
    render(<RecipesPage />)
    const list = within(await screen.findByRole('list', { name: 'Recipes' }))
    expect(screen.getByText('2 recipes')).toBeInTheDocument()
    expect(list.getAllByRole('button').map((b) => b.querySelector('span')?.textContent)).toEqual([
      'Bread',
      'Soup'
    ])
    expect(list.getByText('Warming')).toBeInTheDocument()
    expect(list.getByText('5 min')).toBeInTheDocument()
    expect(list.getByText('Serves 2')).toBeInTheDocument()
    expect(list.getByText('1 ingredient')).toBeInTheDocument()
    expect(list.getByText('2 ingredients')).toBeInTheDocument()
    expect(list.getByText('baking')).toBeInTheDocument()

    await user.click(list.getByRole('button', { name: /Soup/ }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Soup' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All recipes' }))
    expect(await screen.findByText('2 recipes')).toBeInTheDocument()
  })

  it('says "1 recipe" for a single recipe', async () => {
    createFakeApi([{ title: 'Soup' }])
    render(<RecipesPage />)
    expect(await screen.findByText('1 recipe')).toBeInTheDocument()
  })

  it('opens straight to a recipe when given one', async () => {
    createFakeApi([{ title: 'Soup', tags: ['vegan'] }])
    const onTagSelect = vi.fn()
    render(<RecipesPage initialRecipeId={1} onTagSelect={onTagSelect} />)
    await user.click(await screen.findByRole('button', { name: 'Show recipes tagged vegan' }))
    expect(onTagSelect).toHaveBeenCalledWith('vegan')
  })

  it('edits a recipe, replacing and removing ingredients and tags', async () => {
    createFakeApi([
      {
        title: 'Soup',
        ingredients: [{ name: 'water' }, { name: 'salt' }],
        tags: ['dinner', 'soup']
      },
      { title: 'Stew', tags: ['winter'] }
    ])
    render(<RecipesPage />)
    await user.click(await screen.findByRole('button', { name: /Soup/ }))
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('heading', { name: 'Edit Soup' })).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Title'))
    await user.type(screen.getByLabelText('Title'), 'Tomato soup')
    await user.click(screen.getByRole('button', { name: 'Remove ingredient 2' }))
    await user.click(screen.getByRole('button', { name: 'Remove tag dinner' }))
    await user.type(screen.getByRole('combobox', { name: 'Tags' }), 'win')
    await user.click(await screen.findByRole('option', { name: 'winter' }))
    await user.clear(screen.getByLabelText('Ingredient 1 name'))
    await user.type(screen.getByLabelText('Ingredient 1 name'), 'tomatoes')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Tomato soup' })
    ).toBeInTheDocument()
    const ingredients = within(screen.getByRole('region', { name: 'Ingredients' }))
    expect(ingredients.getAllByRole('listitem')).toHaveLength(1)
    expect(ingredients.getByText('tomatoes')).toBeInTheDocument()
    const tags = within(screen.getByRole('list', { name: 'Tags' }))
    expect(tags.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['soup', 'winter'])
  })

  it('cancelling an edit returns to the recipe; cancelling a new recipe returns to the list', async () => {
    createFakeApi([{ title: 'Soup' }])
    render(<RecipesPage />)
    await user.click(await screen.findByRole('button', { name: /Soup/ }))
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Soup' })).toBeInTheDocument()
    expect(screen.getByText('No ingredients listed.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'All recipes' }))
    await user.click(await screen.findByRole('button', { name: 'Add recipe' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByText('1 recipe')).toBeInTheDocument()
  })

  it('deletes a recipe after confirming', async () => {
    const api = createFakeApi([{ title: 'Soup' }])
    render(<RecipesPage />)
    await user.click(await screen.findByRole('button', { name: /Soup/ }))
    await user.click(await screen.findByRole('button', { name: 'Delete' }))

    const dialog = screen.getByRole('dialog', { name: 'Delete this recipe?' })
    expect(dialog).toHaveTextContent('"Soup" will be removed from this computer.')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.recipes.delete).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Delete recipe' }))
    expect(await screen.findByText('No recipes yet')).toBeInTheDocument()
    expect(api.recipes.delete).toHaveBeenCalledWith(1)
  })

  it('keeps the dialog open with a message if deleting fails', async () => {
    const api = createFakeApi([{ title: 'Soup' }])
    api.recipes.delete.mockRejectedValueOnce(new Error('disk full'))
    render(<RecipesPage />)
    await user.click(await screen.findByRole('button', { name: /Soup/ }))
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Delete recipe' }))
    expect(
      await screen.findByText('The recipe could not be deleted. Please try again.')
    ).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('"Soup" will be removed')
  })

  it('has no accessibility violations on the list, recipe and form views', async () => {
    createFakeApi([
      { title: 'Soup', servings: 2, ingredients: [{ quantity: 1, unit: 'l', name: 'water' }] }
    ])
    const { container } = render(<RecipesPage />)
    await user.click(await screen.findByRole('button', { name: /Soup/ }))
    await screen.findByRole('heading', { level: 2, name: 'Soup' })
    expect(await axeViolations(container)).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    expect(await axeViolations(container)).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(await screen.findByRole('button', { name: 'All recipes' }))
    await screen.findByRole('list', { name: 'Recipes' })
    expect(await axeViolations(container)).toEqual([])
  })
})
