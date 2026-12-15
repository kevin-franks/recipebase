import { screen } from '@testing-library/react'
import { act } from 'react'

describe('renderer entry point', () => {
  it('mounts the app into #root', async () => {
    const root = document.createElement('div')
    root.id = 'root'
    document.body.appendChild(root)
    await act(async () => {
      await import('./main')
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Recipes' })).toBeInTheDocument()
    expect(await screen.findByText('No recipes yet')).toBeInTheDocument()
  })
})
