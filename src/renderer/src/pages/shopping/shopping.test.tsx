import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@renderer/App'
import { axeViolations } from '@renderer/test/axe'
import { createFakeApi } from '@renderer/test/fake-api'
import { defaultListName } from './ListForm'
import { ShoppingPage } from './ShoppingPage'

const user = userEvent.setup()

const crust = {
  title: 'Pie crust',
  ingredients: [
    { quantity: 1.25, unit: 'cup', name: 'flour' },
    { quantity: 0.5, unit: 'cup', name: 'butter' },
    { name: 'salt' }
  ]
}
const apple = {
  title: 'Apple pie',
  servings: 8,
  components: [{ recipeId: 1, amount: 2 }],
  ingredients: [
    { quantity: 6, name: 'apples' },
    { quantity: 2, unit: 'tbsp', name: 'butter' }
  ]
}
const pecan = {
  title: 'Pecan pie',
  components: [{ recipeId: 1 }],
  ingredients: [
    { quantity: 2, unit: 'cups', name: 'pecans' },
    { quantity: 3, name: 'eggs' }
  ]
}

const aisle = (name: string) => within(screen.getByRole('region', { name }))
const itemsIn = (name: string) =>
  aisle(name)
    .getAllByRole('listitem')
    .map((li) => li.textContent)

async function newList(name = 'Pie night') {
  await user.click(await screen.findByRole('button', { name: 'New shopping list' }))
  const field = await screen.findByLabelText('List name')
  await user.clear(field)
  await user.type(field, name)
}

async function makeList(api = createFakeApi([crust, apple, pecan])) {
  const list = await api.shopping.create({
    name: 'Pie night',
    recipes: [{ recipeId: 2 }, { recipeId: 3 }]
  })
  const { container } = render(<ShoppingPage />)
  await user.click(await screen.findByRole('button', { name: /^Pie night/ }))
  await screen.findByRole('heading', { level: 2, name: 'Pie night' })
  return { api, list, container }
}

describe('shopping lists', () => {
  it('makes one list from two pies, scaled by servings, with their shared crust merged', async () => {
    const api = createFakeApi([crust, apple, pecan])
    render(<ShoppingPage />)
    expect(await screen.findByText('No shopping lists')).toBeInTheDocument()
    await newList()

    await user.click(screen.getByRole('checkbox', { name: 'Apple pie' }))
    const servings = screen.getByLabelText('Apple pie servings')
    expect(servings).toHaveValue('8')
    await user.clear(servings)
    await user.type(servings, '16')
    await user.click(screen.getByRole('checkbox', { name: 'Pecan pie' }))
    expect(screen.getByLabelText('Pecan pie batches')).toHaveValue('1')
    await user.click(screen.getByRole('button', { name: 'Create list' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Pie night' })).toBeInTheDocument()
    expect(api.shopping.create).toHaveBeenCalledWith({
      name: 'Pie night',
      recipes: [
        { recipeId: 2, scale: 2 },
        { recipeId: 3, scale: 1 }
      ]
    })
    expect(screen.getByText('For Apple pie ×2, Pecan pie')).toBeInTheDocument()
    expect(screen.getByText('0 of 6 items checked off')).toBeInTheDocument()
    // Five crusts: 6 1/4 cups flour; butter 2 1/2 cups + 4 tbsp = 2 3/4 cups.
    expect(itemsIn('Produce')).toEqual(['12 applesApple pie'])
    expect(itemsIn('Dairy & eggs')).toEqual([
      '2 3/4 cups butterApple pie, Pecan pie',
      '3 eggsPecan pie'
    ])
    expect(itemsIn('Baking')).toEqual(['6 1/4 cups flourApple pie, Pecan pie'])
    expect(itemsIn('Pantry')).toEqual(['2 cups pecansPecan pie'])
    expect(itemsIn('Spices')).toEqual(['saltApple pie, Pecan pie'])
  })

  it('checks items off, moves them down, and removes them', async () => {
    const { api } = await makeList()
    await user.click(screen.getByRole('checkbox', { name: /butter/ }))
    expect(screen.getByText('1 of 6 items checked off')).toBeInTheDocument()
    expect(itemsIn('Dairy & eggs')[1]).toMatch(/butter/)
    expect(screen.getByText('1 5/8 cups butter')).toHaveClass('line-through')

    await user.click(screen.getByRole('checkbox', { name: /butter/ }))
    expect(screen.getByText('0 of 6 items checked off')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: /eggs/ }))
    await user.click(screen.getByRole('checkbox', { name: /salt/ }))
    await user.click(screen.getByRole('button', { name: 'Remove checked items' }))
    expect(screen.getByText('0 of 4 items checked off')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Spices' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove checked items' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove 2 cups pecans' }))
    expect(screen.queryByText('2 cups pecans')).not.toBeInTheDocument()
    expect(api.shopping.deleteItem).toHaveBeenCalled()
  })

  it('adds typed items, merging them with what is already there', async () => {
    await makeList()
    const field = screen.getByLabelText('Add an item')
    await user.type(field, '2 more eggs{Enter}')
    expect(field).toHaveValue('')
    expect(screen.getByText('2 more eggs')).toBeInTheDocument()
    await user.type(field, '1/2 cup butter')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByText('2 1/8 cups butter')).toBeInTheDocument()
    await user.type(field, 'paper towels{Enter}')
    expect(itemsIn('Other')).toEqual(['paper towels'])
    await user.type(field, '   {Enter}')
    expect(screen.getByText('0 of 8 items checked off')).toBeInTheDocument()
  })

  it('renames a list', async () => {
    const { api } = await makeList()
    await user.click(screen.getByRole('button', { name: 'Rename list' }))
    const name = screen.getByLabelText('List name')
    await user.clear(name)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Give the list a name')
    expect(api.shopping.rename).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Pie night' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Rename list' }))
    await user.clear(screen.getByLabelText('List name'))
    await user.type(screen.getByLabelText('List name'), 'Thanksgiving{Enter}')
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Thanksgiving' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    api.shopping.rename.mockRejectedValueOnce(new Error('disk full'))
    await user.click(screen.getByRole('button', { name: 'Rename list' }))
    await user.type(screen.getByLabelText('List name'), '!{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('That change could not be saved.')
    expect(screen.getByLabelText('List name')).toHaveValue('Thanksgiving!')
  })

  it('copies the list as text and prints it', async () => {
    const { api } = await makeList()
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(api.copyText).toHaveBeenCalledWith(expect.stringMatching(/^# Pie night\n/))
    expect(api.copyText.mock.calls[0]![0]).toContain('- [ ] 1 5/8 cups butter')
    expect(screen.getByRole('status')).toHaveTextContent('Copied the list as text')
    await user.click(screen.getByRole('button', { name: 'Print' }))
    expect(print).toHaveBeenCalled()
    print.mockRestore()
  })

  it('says so when copying fails', async () => {
    const { api } = await makeList()
    api.copyText.mockRejectedValueOnce(new Error('no clipboard'))
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(screen.getByRole('alert')).toHaveTextContent('The list could not be copied.')
  })

  it('adds more recipes to a list', async () => {
    const { api } = await makeList()
    await user.click(screen.getByRole('button', { name: 'Add recipes' }))
    expect(
      await screen.findByRole('heading', { name: 'Add recipes to Pie night' })
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add to list' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Pick at least one recipe to add.')

    await user.click(screen.getByRole('checkbox', { name: 'Pecan pie' }))
    await user.click(screen.getByRole('button', { name: 'Add to list' }))
    expect(await screen.findByText('For Apple pie, Pecan pie ×2')).toBeInTheDocument()
    expect(api.shopping.addRecipes).toHaveBeenCalledWith(1, [{ recipeId: 3, scale: 1 }])
    expect(screen.getByText('6 eggs')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add recipes' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Pie night' })).toBeInTheDocument()
  })

  it('deletes a list after asking', async () => {
    await makeList()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete this shopping list?' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Delete list' }))
    expect(await screen.findByText('No shopping lists')).toBeInTheDocument()
  })

  it('says so when a list cannot be deleted', async () => {
    const { api } = await makeList()
    api.shopping.delete.mockRejectedValueOnce(new Error('disk full'))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Delete list' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The list could not be deleted. Please try again.'
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows why a change failed', async () => {
    const { api } = await makeList()
    api.shopping.setChecked.mockRejectedValueOnce(new Error('disk full'))
    await user.click(screen.getByRole('checkbox', { name: /eggs/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That change could not be saved. Please try again.'
    )
    await api.shopping.delete(1)
    await user.type(screen.getByLabelText('Add an item'), 'milk{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This shopping list no longer exists'
    )
    expect(screen.getByLabelText('Add an item')).toHaveValue('milk')
  })

  it('lists saved lists with their progress, and goes back to them', async () => {
    const api = createFakeApi([crust, apple, pecan])
    const list = await api.shopping.create({ name: 'Pie night', recipes: [{ recipeId: 3 }] })
    await api.shopping.setChecked(list.items[0]!.id, true)
    await api.shopping.create({ name: 'Groceries' })
    render(<ShoppingPage />)
    const lists = within(await screen.findByRole('list', { name: 'Shopping lists' }))
    expect(lists.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Groceries0 of 0 items checked off',
      'Pie night1 of 5 items checked offFor Pecan pie'
    ])
    expect(screen.getByText('2 lists')).toBeInTheDocument()

    await user.click(lists.getByRole('button', { name: /^Groceries/ }))
    expect(
      await screen.findByText('This list is empty. Add recipes or type items above.')
    ).toBeInTheDocument()
    expect(screen.queryByText(/^For /)).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Add an item'), 'milk{Enter}')
    expect(screen.getByText('0 of 1 item checked off')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'All lists' }))
    expect(await screen.findByText('0 of 1 item checked off')).toBeInTheDocument()
  })

  it('makes a list without recipes, and checks the name and amounts first', async () => {
    const api = createFakeApi([crust, apple])
    render(<ShoppingPage />)
    await newList(' ')
    await user.click(screen.getByRole('checkbox', { name: 'Apple pie' }))
    await user.clear(screen.getByLabelText('Apple pie servings'))
    await user.type(screen.getByLabelText('Apple pie servings'), 'lots')
    await user.click(screen.getByRole('button', { name: 'Create list' }))
    expect(screen.getByText('Give the list a name')).toBeInTheDocument()
    expect(screen.getByLabelText('List name')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Apple pie servings')).toHaveAttribute('aria-invalid', 'true')
    expect(
      screen.getByText('Use an amount like 2, 1/2 or 1 1/2 for each recipe.')
    ).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Apple pie servings'))
    await user.click(screen.getByRole('button', { name: 'Create list' }))
    expect(screen.getByLabelText('Apple pie servings')).toHaveAttribute('aria-invalid', 'true')
    await user.type(screen.getByLabelText('Apple pie servings'), '0')
    await user.click(screen.getByRole('button', { name: 'Create list' }))
    expect(screen.getByLabelText('Apple pie servings')).toHaveAttribute('aria-invalid', 'true')
    expect(api.shopping.create).not.toHaveBeenCalled()

    await user.click(screen.getByRole('checkbox', { name: 'Apple pie' }))
    expect(screen.queryByLabelText('Apple pie servings')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('List name'), 'Groceries')
    await user.click(screen.getByRole('button', { name: 'Create list' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Groceries' })).toBeInTheDocument()
    expect(api.shopping.create).toHaveBeenCalledWith({ name: ' Groceries', recipes: [] })
  })

  it('filters the recipes to pick from', async () => {
    createFakeApi([crust, apple, pecan])
    render(<ShoppingPage />)
    await newList()
    await user.type(screen.getByLabelText('Find a recipe'), 'PIE')
    expect(screen.getAllByRole('checkbox')).toHaveLength(3)
    await user.type(screen.getByLabelText('Find a recipe'), ' n')
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.getByText('No recipes match “PIE n”.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByText('No shopping lists')).toBeInTheDocument()
  })

  it('explains that a list can be typed by hand when there are no recipes', async () => {
    createFakeApi()
    render(<ShoppingPage />)
    await newList()
    expect(
      screen.getByText('You have no recipes yet. You can still make a list and type items into it.')
    ).toBeInTheDocument()
  })

  it('shows the reason a list could not be made', async () => {
    const api = createFakeApi([crust, apple, pecan])
    render(<ShoppingPage />)
    await newList()
    await user.click(screen.getByRole('checkbox', { name: 'Pecan pie' }))
    await api.recipes.delete(3)
    await user.click(screen.getByRole('button', { name: 'Create list' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'One of the recipes no longer exists'
    )
    expect(screen.getByRole('button', { name: 'Create list' })).toBeEnabled()

    api.shopping.create.mockRejectedValueOnce(new Error('disk full'))
    await user.click(screen.getByRole('checkbox', { name: 'Pecan pie' }))
    await user.click(screen.getByRole('button', { name: 'Create list' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The list could not be saved. Please try again.'
    )
  })

  it('handles lists and recipes that cannot be loaded', async () => {
    const api = createFakeApi()
    api.shopping.list.mockRejectedValueOnce(new Error('boom'))
    const { unmount } = render(<ShoppingPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your shopping lists could not be loaded.'
    )
    unmount()

    render(<ShoppingPage />)
    api.recipes.list.mockRejectedValueOnce(new Error('boom'))
    await user.click(await screen.findByRole('button', { name: 'New shopping list' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Your recipes could not be loaded.')
  })

  it('handles a list that is missing or cannot be loaded', async () => {
    const api = createFakeApi()
    await api.shopping.create({ name: 'Gone' })
    await api.shopping.create({ name: 'Broken' })
    render(<ShoppingPage />)
    api.shopping.get.mockResolvedValueOnce(null)
    await user.click(await screen.findByRole('button', { name: /^Gone/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This shopping list no longer exists.'
    )
    await user.click(screen.getByRole('button', { name: 'All lists' }))
    api.shopping.get.mockRejectedValueOnce(new Error('boom'))
    await user.click(await screen.findByRole('button', { name: /^Broken/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This shopping list could not be loaded.'
    )
  })

  it('has no accessibility problems', async () => {
    const { container } = await makeList()
    expect(await axeViolations(container)).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Add recipes' }))
    await screen.findByRole('checkbox', { name: 'Apple pie' })
    expect(await axeViolations(container)).toEqual([])
  })

  it('names new lists after the day', () => {
    expect(defaultListName(new Date(2026, 11, 16))).toBe('Shopping for Dec 16')
    expect(defaultListName()).toMatch(/^Shopping for \w{3} \d{1,2}$/)
  })
})

describe('shopping from a recipe', () => {
  it('starts a new list with the recipe already picked', async () => {
    createFakeApi([crust, apple])
    render(<App />)
    await user.click(await screen.findByRole('button', { name: /^Apple pie/ }))
    await user.click(await screen.findByRole('button', { name: 'Shopping list' }))
    expect(await screen.findByLabelText('Apple pie servings')).toHaveValue('8')
    expect(screen.getByRole('checkbox', { name: 'Apple pie' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Pie crust' })).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Create list' }))
    expect(await screen.findByText('For Apple pie')).toBeInTheDocument()
  })

  it('starts at one batch for a recipe without servings', async () => {
    createFakeApi([crust])
    render(<ShoppingPage initialRecipeId={1} />)
    expect(await screen.findByLabelText('Pie crust batches')).toHaveValue('1')
  })

  it('still loads when the recipes cannot be', async () => {
    const api = createFakeApi([crust])
    api.recipes.list.mockRejectedValueOnce(new Error('boom'))
    render(<ShoppingPage initialRecipeId={1} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Your recipes could not be loaded.')
  })

  it('starts an empty list when the recipe has been deleted', async () => {
    createFakeApi([crust])
    render(<ShoppingPage initialRecipeId={42} />)
    expect(await screen.findByRole('checkbox', { name: 'Pie crust' })).not.toBeChecked()
  })
})
