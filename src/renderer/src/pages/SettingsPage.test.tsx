import { render, screen } from '@testing-library/react'
import { SettingsPage } from './SettingsPage'

describe('SettingsPage', () => {
  it('shows the app version from the main process', async () => {
    window.api = {
      getAppInfo: vi
        .fn()
        .mockResolvedValue({ name: 'RecipeBase', version: '1.2.3', platform: 'darwin' })
    }
    render(<SettingsPage />)
    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(await screen.findByTestId('app-version')).toHaveTextContent('1.2.3')
    expect(screen.getByText('darwin')).toBeInTheDocument()
    expect(screen.getByText('On this computer only')).toBeInTheDocument()
  })

  it('shows a message if app details cannot be loaded', async () => {
    window.api = { getAppInfo: vi.fn().mockRejectedValue(new Error('boom')) }
    render(<SettingsPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
  })

  it('ignores results that arrive after it closes', async () => {
    let resolve!: (value: unknown) => void
    let reject!: (error: unknown) => void
    window.api = {
      getAppInfo: vi
        .fn()
        .mockReturnValueOnce(new Promise((r) => (resolve = r)))
        .mockReturnValueOnce(new Promise((_, r) => (reject = r)))
    } as unknown as typeof window.api
    const first = render(<SettingsPage />)
    first.unmount()
    const second = render(<SettingsPage />)
    second.unmount()
    resolve({ name: 'RecipeBase', version: '9', platform: 'linux' })
    reject(new Error('late'))
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByText('9')).not.toBeInTheDocument()
  })
})
