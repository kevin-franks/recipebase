import { render, screen } from '@testing-library/react'
import { createFakeApi } from '@renderer/test/fake-api'
import { RecipeList } from './RecipeList'

describe('RecipeList', () => {
  it('shows a loading message, then the list', async () => {
    createFakeApi([{ title: 'Soup' }])
    render(<RecipeList onOpen={vi.fn()} onAdd={vi.fn()} onImport={vi.fn()} onExport={vi.fn()} />)
    expect(screen.getByText('Loading recipes…')).toBeInTheDocument()
    expect(await screen.findByText('Soup')).toBeInTheDocument()
  })

  it('shows a message when recipes cannot be loaded', async () => {
    const api = createFakeApi()
    api.recipes.list.mockRejectedValueOnce(new Error('boom'))
    render(<RecipeList onOpen={vi.fn()} onAdd={vi.fn()} onImport={vi.fn()} onExport={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
  })

  it('ignores a response that arrives after it closes', async () => {
    const api = createFakeApi()
    let resolve!: (value: []) => void
    let reject!: (error: Error) => void
    api.recipes.list
      .mockReturnValueOnce(new Promise((r) => (resolve = r)))
      .mockReturnValueOnce(new Promise((_, r) => (reject = r)))
    render(
      <RecipeList onOpen={vi.fn()} onAdd={vi.fn()} onImport={vi.fn()} onExport={vi.fn()} />
    ).unmount()
    render(
      <RecipeList onOpen={vi.fn()} onAdd={vi.fn()} onImport={vi.fn()} onExport={vi.fn()} />
    ).unmount()
    resolve([])
    reject(new Error('late'))
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
