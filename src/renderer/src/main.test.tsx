import { screen } from '@testing-library/react'
import { act } from 'react'

describe('renderer entry point', () => {
  it('mounts the app into #root', async () => {
    window.api = {
      getAppInfo: vi
        .fn()
        .mockResolvedValue({ name: 'RecipeBase', version: '0.1.0', platform: 'darwin' })
    }
    const root = document.createElement('div')
    root.id = 'root'
    document.body.appendChild(root)
    await act(async () => {
      await import('./main')
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Recipes' })).toBeInTheDocument()
  })
})
