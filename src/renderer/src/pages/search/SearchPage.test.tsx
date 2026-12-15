import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createFakeApi } from '@renderer/test/fake-api'
import { axeViolations } from '@renderer/test/axe'
import { SearchPage } from './SearchPage'

const user = userEvent.setup()
const seed = () =>
  createFakeApi([
    { title: 'Chicken soup', ingredients: [{ name: 'chicken' }], tags: ['soup', 'quick'] },
    { title: 'Lentil soup', ingredients: [{ name: 'lentils' }], tags: ['soup', 'vegan'] },
    { title: 'Brownies', tags: ['dessert'] }
  ])

const resultTitles = () =>
  within(screen.getByRole('list', { name: 'Search results' }))
    .getAllByRole('button')
    .map((b) => b.querySelector('span')!.textContent)

describe('SearchPage', () => {
  it('shows every recipe and tag with counts to start', async () => {
    seed()
    render(<SearchPage onOpen={vi.fn()} />)
    expect(await screen.findByText('3 recipes')).toBeInTheDocument()
    const tags = within(screen.getByRole('list', { name: 'Tags' }))
    expect(tags.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'dessert 1',
      'quick 1',
      'soup 2',
      'vegan 1'
    ])
    expect(screen.getByRole('searchbox', { name: 'Search recipes' })).toHaveFocus()
  })

  it('searches as you type, after a short pause', async () => {
    const api = seed()
    render(<SearchPage onOpen={vi.fn()} />)
    await screen.findByText('3 recipes')
    await user.type(screen.getByRole('searchbox'), 'lentil')
    expect(await screen.findByText('1 recipe found')).toBeInTheDocument()
    expect(resultTitles()).toEqual(['Lentil soup'])
    // Typing six letters quickly sends one search, not six.
    expect(api.recipes.search.mock.calls.filter(([q]) => q.text !== '')).toHaveLength(1)
  })

  it('filters by tags, matching all by default or any when chosen', async () => {
    seed()
    render(<SearchPage onOpen={vi.fn()} />)
    await user.click(await screen.findByRole('button', { name: 'soup 2' }))
    await waitFor(() => expect(resultTitles()).toEqual(['Chicken soup', 'Lentil soup']))
    expect(screen.queryByRole('group', { name: 'Match' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'vegan 1' }))
    await waitFor(() => expect(resultTitles()).toEqual(['Lentil soup']))
    expect(screen.getByRole('button', { name: 'All tags' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Any tag' }))
    await waitFor(() => expect(resultTitles()).toEqual(['Chicken soup', 'Lentil soup']))

    await user.click(screen.getByRole('button', { name: 'soup 2' }))
    await waitFor(() => expect(resultTitles()).toEqual(['Lentil soup']))
    expect(screen.getByRole('button', { name: 'vegan 1' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('combines text and tags, says when nothing matches, and clears', async () => {
    seed()
    render(<SearchPage onOpen={vi.fn()} />)
    await user.click(await screen.findByRole('button', { name: 'dessert 1' }))
    await user.type(screen.getByRole('searchbox'), 'soup')
    expect(await screen.findByText('No recipes match.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Search results' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(await screen.findByText('3 recipes')).toBeInTheDocument()
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()
  })

  it('starts with the tags it is given and opens a result', async () => {
    seed()
    const onOpen = vi.fn()
    render(<SearchPage initialTags={['vegan']} onOpen={onOpen} />)
    expect(await screen.findByText('1 recipe found')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Lentil soup/ }))
    expect(onOpen).toHaveBeenCalledWith(2)
  })

  it('explains itself when there is nothing to search', async () => {
    createFakeApi()
    render(<SearchPage onOpen={vi.fn()} />)
    expect(await screen.findByText('Nothing to search yet')).toBeInTheDocument()
  })

  it('shows recipes without tags and hides the tag filter', async () => {
    createFakeApi([{ title: 'Toast' }])
    render(<SearchPage onOpen={vi.fn()} />)
    expect(await screen.findByText('1 recipe')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Filter by tag' })).not.toBeInTheDocument()
  })

  it('shows a message if search fails', async () => {
    const api = seed()
    api.recipes.search.mockRejectedValueOnce(new Error('boom'))
    render(<SearchPage onOpen={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Search is not available')
  })

  it('shows a message if tags cannot be loaded', async () => {
    const api = seed()
    api.tags.list.mockRejectedValueOnce(new Error('boom'))
    render(<SearchPage onOpen={vi.fn()} />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('ignores responses that arrive after it closes', async () => {
    const api = seed()
    let resolveTags!: (v: []) => void
    let rejectTags!: (e: Error) => void
    let resolveSearch!: (v: []) => void
    let rejectSearch!: (e: Error) => void
    api.tags.list
      .mockReturnValueOnce(new Promise((r) => (resolveTags = r)))
      .mockReturnValueOnce(new Promise((_, r) => (rejectTags = r)))
    api.recipes.search
      .mockReturnValueOnce(new Promise((r) => (resolveSearch = r)))
      .mockReturnValueOnce(new Promise((_, r) => (rejectSearch = r)))
    render(<SearchPage onOpen={vi.fn()} />).unmount()
    render(<SearchPage onOpen={vi.fn()} />).unmount()
    await act(async () => {
      resolveTags([])
      rejectTags(new Error('late'))
      resolveSearch([])
      rejectSearch(new Error('late'))
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('has no accessibility violations', async () => {
    seed()
    const { container } = render(<SearchPage onOpen={vi.fn()} />)
    await user.click(await screen.findByRole('button', { name: 'soup 2' }))
    await user.click(screen.getByRole('button', { name: 'vegan 1' }))
    await screen.findByRole('group', { name: 'Match' })
    expect(await axeViolations(container)).toEqual([])
  })
})
