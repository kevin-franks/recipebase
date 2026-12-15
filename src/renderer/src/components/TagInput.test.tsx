import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { TagInput } from './TagInput'

const user = userEvent.setup()

function Harness({
  initial = [] as string[],
  suggestions = ['dinner', 'dessert', 'vegan', 'quick dinner']
}) {
  const [tags, setTags] = useState(initial)
  return (
    <>
      <label htmlFor="tags">Tags</label>
      <TagInput id="tags" value={tags} onChange={setTags} suggestions={suggestions} />
      <output data-testid="value">{JSON.stringify(tags)}</output>
      <button type="button">Elsewhere</button>
    </>
  )
}

const value = () => JSON.parse(screen.getByTestId('value').textContent!) as string[]
const input = () => screen.getByRole('combobox', { name: 'Tags' })

describe('TagInput', () => {
  it('adds normalized tags with Enter or comma and ignores duplicates and blanks', async () => {
    render(<Harness suggestions={[]} />)
    await user.type(input(), '  Weeknight  Meals {Enter}')
    await user.type(input(), 'spicy,')
    await user.type(input(), 'SPICY{Enter}')
    await user.type(input(), '   {Enter}')
    expect(value()).toEqual(['weeknight meals', 'spicy'])
    expect(input()).toHaveValue('')
  })

  it('removes a tag with its button or with Backspace in an empty box', async () => {
    render(<Harness initial={['a', 'b', 'c']} />)
    await user.click(screen.getByRole('button', { name: 'Remove tag b' }))
    expect(value()).toEqual(['a', 'c'])
    await user.type(input(), 'x{Backspace}{Backspace}')
    expect(value()).toEqual(['a'])
  })

  it('suggests existing tags, starting-with matches first, leaving out ones already added', async () => {
    render(<Harness initial={['vegan']} />)
    await user.type(input(), 'din')
    const options = screen.getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['dinner', 'quick dinner'])
    expect(input()).toHaveAttribute('aria-expanded', 'true')
  })

  it('picks a suggestion with the arrow keys and Enter', async () => {
    render(<Harness />)
    await user.type(input(), 'd')
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}{ArrowDown}')
    expect(screen.getByRole('option', { name: 'dessert' })).toHaveAttribute('aria-selected', 'true')
    expect(input()).toHaveAttribute(
      'aria-activedescendant',
      screen.getByRole('option', { name: 'dessert' }).id
    )
    await user.keyboard('{Enter}')
    expect(value()).toEqual(['dessert'])
  })

  it('opens suggestions with the down arrow and stops at the ends of the list', async () => {
    render(<Harness suggestions={['dinner', 'vegan']} />)
    await user.click(input())
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    await user.keyboard('{ArrowUp}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(screen.getByRole('option', { name: 'vegan' })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard(',')
    expect(value()).toEqual(['vegan'])
  })

  it('adds a suggestion when clicked', async () => {
    render(<Harness />)
    await user.click(input())
    await user.click(screen.getByRole('option', { name: 'vegan' }))
    expect(value()).toEqual(['vegan'])
    expect(input()).toHaveFocus()
  })

  it('keeps a half-typed tag when focus leaves the box', async () => {
    render(<Harness />)
    await user.type(input(), 'brunch')
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }))
    expect(value()).toEqual(['brunch'])
  })

  it('does not add anything on Enter with an empty box and nothing highlighted', async () => {
    render(<Harness />)
    await user.click(input())
    await user.keyboard('{Enter}')
    expect(value()).toEqual([])
  })
})
