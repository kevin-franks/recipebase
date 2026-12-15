import { render, screen } from '@testing-library/react'
import { Button } from './button'

describe('Button', () => {
  it('renders a button with the default style', () => {
    render(<Button>Save</Button>)
    expect(screen.getByRole('button', { name: 'Save' })).toHaveClass('bg-primary')
  })

  it('can render its child element instead', () => {
    render(
      <Button asChild variant="outline">
        <a href="#top">Top</a>
      </Button>
    )
    const link = screen.getByRole('link', { name: 'Top' })
    expect(link).toHaveClass('border')
  })
})
