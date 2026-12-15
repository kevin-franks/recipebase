import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createFakeApi } from '@renderer/test/fake-api'
import { RecipeForm } from './RecipeForm'

const user = userEvent.setup()

describe('RecipeForm', () => {
  it('shows field errors and does not save invalid input', async () => {
    const api = createFakeApi()
    const onSaved = vi.fn()
    render(<RecipeForm recipe={null} onSaved={onSaved} onCancel={vi.fn()} />)
    await user.type(screen.getByLabelText('Servings'), 'lots')
    await user.type(screen.getByLabelText('Ingredient 1 quantity'), 'abc')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))

    expect(screen.getByText('Title is required')).toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Enter a whole number')).toBeInTheDocument()
    expect(
      screen.getByText('Use a number like 2, 1/2 or 1 1/2. Ingredient name is required')
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Ingredient 1 quantity')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Ingredient 1 name')).toHaveAttribute('aria-invalid', 'true')
    expect(api.recipes.create).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Title'), 'Toast')
    await user.clear(screen.getByLabelText('Servings'))
    await user.click(screen.getByRole('button', { name: 'Remove ingredient 1' }))
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))
    expect(screen.queryByText('Title is required')).not.toBeInTheDocument()
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Toast', ingredients: [] })
    )
  })

  it('tells the user when saving fails and lets them retry', async () => {
    const api = createFakeApi()
    api.recipes.create.mockRejectedValueOnce(new Error('disk full'))
    const onSaved = vi.fn()
    render(<RecipeForm recipe={null} onSaved={onSaved} onCancel={vi.fn()} />)
    await user.type(screen.getByLabelText('Title'), 'Toast')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved')
    expect(screen.getByRole('button', { name: 'Save recipe' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Save recipe' }))
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows one error for the tags field when a tag is too long', async () => {
    createFakeApi()
    render(<RecipeForm recipe={null} onSaved={vi.fn()} onCancel={vi.fn()} />)
    await user.type(screen.getByLabelText('Title'), 'Toast')
    await user.type(screen.getByRole('combobox', { name: 'Tags' }), `${'x'.repeat(41)}{Enter}`)
    expect(screen.getByText('Press Enter or comma to add a tag.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))
    expect(screen.getByText('Tags can be up to 40 characters')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Tags' })).toHaveAccessibleDescription(
      'Tags can be up to 40 characters'
    )
  })

  it('still works if tag suggestions cannot be loaded', async () => {
    const api = createFakeApi()
    api.tags.list.mockRejectedValueOnce(new Error('boom'))
    render(<RecipeForm recipe={null} onSaved={vi.fn()} onCancel={vi.fn()} />)
    await user.type(screen.getByRole('combobox', { name: 'Tags' }), 'vegan{Enter}')
    expect(screen.getByRole('button', { name: 'Remove tag vegan' })).toBeInTheDocument()
  })

  it('ignores tag suggestions that arrive after it closes', async () => {
    const api = createFakeApi()
    let resolve!: (v: { name: string; count: number }[]) => void
    api.tags.list.mockReturnValueOnce(new Promise((r) => (resolve = r)))
    render(<RecipeForm recipe={null} onSaved={vi.fn()} onCancel={vi.fn()} />).unmount()
    await act(async () => resolve([{ name: 'late', count: 1 }]))
    expect(api.tags.list).toHaveBeenCalled()
  })

  it('disables the save button while saving', async () => {
    const api = createFakeApi()
    api.recipes.create.mockReturnValueOnce(new Promise(() => {}))
    render(<RecipeForm recipe={null} onSaved={vi.fn()} onCancel={vi.fn()} />)
    await user.type(screen.getByLabelText('Title'), 'Toast')
    await user.click(screen.getByRole('button', { name: 'Save recipe' }))
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
  })
})
