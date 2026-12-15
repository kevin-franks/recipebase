import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeToggle } from './ThemeToggle'

describe('ThemeToggle', () => {
  it.each([
    ['light', 'dark', 'Theme: Light. Switch to Dark'],
    ['dark', 'system', 'Theme: Dark. Switch to System'],
    ['system', 'light', 'Theme: System. Switch to Light']
  ] as const)('from %s switches to %s', async (theme, next, label) => {
    const onChange = vi.fn()
    render(<ThemeToggle theme={theme} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: label }))
    expect(onChange).toHaveBeenCalledWith(next)
  })
})
