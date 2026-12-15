import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createFakeApi } from '@renderer/test/fake-api'
import { RecipeDetail } from './RecipeDetail'

describe('RecipeDetail', () => {
  const props = { onBack: vi.fn(), onEdit: vi.fn(), onDeleted: vi.fn(), onOpen: vi.fn() }

  it('shows a message for a recipe that no longer exists', async () => {
    createFakeApi()
    render(<RecipeDetail id={99} {...props} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('no longer exists')
    await userEvent.click(screen.getByRole('button', { name: 'All recipes' }))
    expect(props.onBack).toHaveBeenCalled()
  })

  it('shows a message when loading fails', async () => {
    const api = createFakeApi()
    api.recipes.get.mockRejectedValueOnce(new Error('boom'))
    render(<RecipeDetail id={1} {...props} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
  })

  it('shows prep time and ingredients without quantities', async () => {
    createFakeApi([{ title: 'Salad', prepMinutes: 10, ingredients: [{ name: 'lettuce' }] }])
    render(<RecipeDetail id={1} {...props} />)
    expect(await screen.findByText('Prep 10 min')).toBeInTheDocument()
    expect(screen.getByText('lettuce')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Instructions' })).not.toBeInTheDocument()
  })

  it('ignores a response that arrives after it closes', async () => {
    const api = createFakeApi([{ title: 'Salad' }])
    let resolve!: (value: null) => void
    let reject!: (error: Error) => void
    api.recipes.get
      .mockReturnValueOnce(new Promise((r) => (resolve = r)))
      .mockReturnValueOnce(new Promise((_, r) => (reject = r)))
    render(<RecipeDetail id={1} {...props} />).unmount()
    render(<RecipeDetail id={1} {...props} />).unmount()
    resolve(null)
    reject(new Error('late'))
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
