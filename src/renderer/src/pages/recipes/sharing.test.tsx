import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axeViolations } from '@renderer/test/axe'
import { createFakeApi } from '@renderer/test/fake-api'
import { exportMessage } from './ExportRecipes'
import { importMessage } from './ImportRecipes'
import { RecipesPage } from './RecipesPage'

const user = userEvent.setup()

const crust = { title: 'Pie crust', ingredients: [{ quantity: 1.25, unit: 'cup', name: 'flour' }] }
const apple = {
  title: 'Apple pie',
  tags: ['dessert'],
  components: [{ recipeId: 1, amount: 2 }],
  ingredients: [{ quantity: 6, name: 'apples' }]
}

const pecanFile = [
  '---',
  'title: Pecan pie',
  'tags: [dessert, holiday]',
  'includes:',
  '  - title: Pie crust',
  '    amount: 1',
  '  - title: Caramel',
  '---',
  '# Pecan pie',
  '',
  '## Ingredients',
  '- 2 cups pecans',
  '- 3 eggs',
  ''
].join('\n')

const openRecipe = async (title: string) => {
  await user.click(await screen.findByRole('button', { name: new RegExp(`^${title}`) }))
  return screen.findByRole('heading', { level: 2, name: title })
}

describe('exporting recipes', () => {
  it('saves one recipe from its page as a markdown file', async () => {
    const api = createFakeApi([crust, apple])
    render(<RecipesPage />)
    await openRecipe('Apple pie')

    await user.click(screen.getByRole('button', { name: 'Export' }))
    expect(api.sharing.export).toHaveBeenCalledWith([2])
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    api.files.savePath = '/home/cook/apple-pie.md'
    await user.click(screen.getByRole('button', { name: 'Export' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Saved the recipe to /home/cook/apple-pie.md'
    )
    const file = api.files.disk['/home/cook/apple-pie.md']!
    expect(file).toContain('# Apple pie')
    expect(file).toContain('### Pie crust')
  })

  it('says so when a recipe cannot be exported', async () => {
    const api = createFakeApi([crust])
    render(<RecipesPage />)
    await openRecipe('Pie crust')
    api.sharing.export.mockRejectedValueOnce(new Error('disk full'))
    await user.click(screen.getByRole('button', { name: 'Export' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The recipe could not be exported. Please try again.'
    )
  })

  it('saves a selection of recipes into a folder', async () => {
    const api = createFakeApi([crust, apple, { title: 'Soup' }])
    render(<RecipesPage />)
    await user.click(await screen.findByRole('button', { name: 'Export' }))
    const save = await screen.findByRole('button', { name: 'Export 0 recipes' })
    expect(save).toBeDisabled()

    await user.click(screen.getByRole('checkbox', { name: 'Soup' }))
    expect(screen.getByRole('button', { name: 'Export 1 recipe' })).toBeEnabled()
    await user.click(screen.getByRole('checkbox', { name: 'All recipes' }))
    expect(screen.getByRole('checkbox', { name: 'Pie crust' })).toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: 'Pie crust' }))
    expect(screen.getByRole('checkbox', { name: 'All recipes' })).not.toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: 'All recipes' }))
    await user.click(screen.getByRole('checkbox', { name: 'All recipes' }))
    expect(screen.getByRole('button', { name: 'Export 0 recipes' })).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'All recipes' }))

    // Cancelling the folder dialog stays on this page.
    await user.click(screen.getByRole('button', { name: 'Export 3 recipes' }))
    expect(screen.getByRole('heading', { name: 'Export recipes' })).toBeInTheDocument()

    api.files.openPaths = ['/home/cook/recipes']
    await user.click(screen.getByRole('button', { name: 'Export 3 recipes' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Saved 3 recipes to /home/cook/recipes'
    )
    expect(Object.keys(api.files.disk)).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: 'Export' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(await screen.findByText('3 recipes')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('handles recipes that cannot be loaded or saved', async () => {
    const api = createFakeApi([crust])
    render(<RecipesPage />)
    await user.click(await screen.findByRole('button', { name: 'Export' }))
    await user.click(await screen.findByRole('checkbox', { name: 'Pie crust' }))
    api.sharing.export.mockRejectedValueOnce(new Error('disk full'))
    await user.click(screen.getByRole('button', { name: 'Export 1 recipe' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The recipes could not be saved. Please try again.'
    )

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    api.recipes.list.mockRejectedValueOnce(new Error('boom'))
    await user.click(await screen.findByRole('button', { name: 'Export' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Your recipes could not be loaded.')
  })

  it('ignores a recipe list that arrives after closing', async () => {
    const api = createFakeApi([crust])
    const { unmount } = render(<RecipesPage />)
    const exportButton = await screen.findByRole('button', { name: 'Export' })
    let resolve!: (value: []) => void
    api.recipes.list.mockReturnValueOnce(new Promise((r) => (resolve = r)))
    await user.click(exportButton)
    unmount()
    resolve([])
    await Promise.resolve()
  })
})

describe('importing recipes', () => {
  it('previews files, links the crust you have, and imports', async () => {
    const api = createFakeApi([crust])
    api.files.disk = {
      '/in/pecan-pie.md': pecanFile,
      '/in/notes.md': 'just notes',
      '/in/tea.md':
        '# Tea\n\n- Includes: Honey syrup\n\n## Ingredients\n- 1 tea bag\n\n## Included recipes\n\n### Honey syrup\n'
    }
    const { container } = render(<RecipesPage />)

    // Cancelling the file dialog changes nothing.
    await user.click(await screen.findByRole('button', { name: 'Import' }))
    expect(screen.getByText('1 recipe')).toBeInTheDocument()

    api.files.openPaths = ['/in/pecan-pie.md', '/in/notes.md', '/in/tea.md']
    await user.click(screen.getByRole('button', { name: 'Import' }))
    expect(await screen.findByRole('heading', { name: 'Import recipes' })).toBeInTheDocument()
    const files = within(screen.getByRole('list', { name: 'Recipes to import' }))
    const pecan = within(files.getAllByRole('listitem')[0]!)
    expect(pecan.getByText('Pecan pie')).toBeInTheDocument()
    expect(pecan.getByText('pecan-pie.md · 2 ingredients · dessert, holiday')).toBeInTheDocument()
    expect(
      pecan.getByText('Uses your Pie crust instead of adding another copy.')
    ).toBeInTheDocument()
    expect(pecan.getByText('Leaves out Caramel, which is not in the file.')).toBeInTheDocument()
    expect(files.getByText('tea.md · 1 ingredient')).toBeInTheDocument()
    expect(files.getByText('Also adds Honey syrup.')).toBeInTheDocument()
    expect(
      screen.getByText(/: This file has no recipe title \(a line starting with "# "\)\./)
    ).toBeInTheDocument()
    expect(await axeViolations(container)).toEqual([])

    await user.click(screen.getByRole('checkbox', { name: 'Import Tea' }))
    expect(screen.getByRole('button', { name: 'Import 1 recipe' })).toBeEnabled()
    await user.click(screen.getByRole('checkbox', { name: 'Import Pecan pie' }))
    expect(screen.getByRole('button', { name: 'Import 0 recipes' })).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'Import Pecan pie' }))
    await user.click(screen.getByRole('button', { name: 'Import 1 recipe' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Imported 1 recipe.')
    expect(screen.getByText('2 recipes')).toBeInTheDocument()
    expect(api.sharing.import).toHaveBeenCalledWith([{ key: '1', asCopy: false }])
    await openRecipe('Pecan pie')
    expect(screen.getByRole('button', { name: 'Pie crust' })).toBeInTheDocument()
  })

  it('skips recipes you already have unless you import a copy', async () => {
    const api = createFakeApi([crust, apple])
    api.files.disk = { '/in/a.md': '# Apple pie', '/in/b.md': '# Pie crust' }
    api.files.openPaths = ['/in/a.md', '/in/b.md']
    render(<RecipesPage />)
    await user.click(await screen.findByRole('button', { name: 'Import' }))
    expect(
      await screen.findByText('You already have a recipe called “Apple pie”.')
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import 0 recipes' })).toBeDisabled()
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'What to do with Apple pie' }),
      'Import as a copy'
    )
    await user.click(screen.getByRole('button', { name: 'Import 1 recipe' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Imported 1 recipe.')
    expect(await screen.findByRole('button', { name: /^Apple pie \(2\)/ })).toBeInTheDocument()
  })

  it('says so when files cannot be opened or imported', async () => {
    const api = createFakeApi()
    api.files.disk = { '/in/a.md': '# Soup' }
    render(<RecipesPage />)
    api.sharing.chooseFiles.mockRejectedValueOnce(new Error('boom'))
    await user.click(await screen.findByRole('button', { name: 'Import' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'The files could not be opened. Please try again.'
    )

    api.files.openPaths = ['/in/a.md']
    await user.click(screen.getByRole('button', { name: 'Import' }))
    api.sharing.import.mockRejectedValueOnce(new Error('boom'))
    await user.click(await screen.findByRole('button', { name: 'Import 1 recipe' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The recipes could not be imported. Please try again.'
    )
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByText('No recipes yet')).toBeInTheDocument()
  })

  it('shows only unreadable files when nothing can be imported', async () => {
    const api = createFakeApi()
    api.files.disk = { '/in/a.md': 'notes', '/in/b.md': 'more notes' }
    api.files.openPaths = ['/in/a.md', '/in/b.md']
    render(<RecipesPage />)
    await user.click(await screen.findByRole('button', { name: 'Import' }))
    expect(await screen.findByText('Files that can’t be imported')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Recipes to import' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Import 0 recipes' })).toBeDisabled()
  })
})

describe('messages', () => {
  it('describes exports', () => {
    expect(exportMessage({ status: 'canceled' })).toBeNull()
    expect(exportMessage({ status: 'saved', count: 1, location: '/a.md' })).toBe(
      'Saved the recipe to /a.md'
    )
  })

  it('describes imports', () => {
    expect(importMessage({ imported: [], skipped: [], failed: [] })).toBe('Imported 0 recipes.')
    expect(
      importMessage({
        imported: [
          { id: 1, title: 'A' },
          { id: 2, title: 'B' }
        ],
        skipped: ['C', 'D'],
        failed: [{ fileName: 'e.md', error: 'Title is required' }]
      })
    ).toBe(
      'Imported 2 recipes. Skipped C and D, which you already have. e.md could not be imported: Title is required.'
    )
  })
})
