import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TagChips } from './TagChips'

describe('TagChips', () => {
  it('renders nothing without tags', () => {
    const { container } = render(<TagChips tags={[]} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows plain chips, or buttons when they can be selected', async () => {
    const { rerender } = render(<TagChips tags={['soup']} />)
    expect(screen.getByText('soup').tagName).toBe('SPAN')
    const onSelect = vi.fn()
    rerender(<TagChips tags={['soup']} onSelect={onSelect} />)
    await userEvent.click(screen.getByRole('button', { name: 'Show recipes tagged soup' }))
    expect(onSelect).toHaveBeenCalledWith('soup')
  })
})
