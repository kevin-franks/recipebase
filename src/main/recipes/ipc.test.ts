import { IpcChannels } from '@shared/ipc'
import { registerRecipeHandlers } from './ipc'
import type { RecipeRepository } from './repository'

function setup() {
  const handlers: Record<string, (...args: unknown[]) => unknown> = {}
  const ipcMain = {
    handle: vi.fn((channel: string, fn: (...args: unknown[]) => unknown) => {
      handlers[channel] = fn
    })
  }
  const repo: RecipeRepository = {
    list: vi.fn(() => []),
    get: vi.fn(() => null),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(() => ({ deleted: true, usedIn: [] })),
    search: vi.fn(() => []),
    listTags: vi.fn(() => [])
  }
  registerRecipeHandlers(ipcMain, repo)
  const call = (channel: string, ...args: unknown[]) => handlers[channel]!({}, ...args)
  return { repo, call }
}

describe('recipe IPC handlers', () => {
  it('passes valid requests to the repository', () => {
    const { repo, call } = setup()
    call(IpcChannels.listRecipes)
    call(IpcChannels.getRecipe, 3)
    call(IpcChannels.createRecipe, { title: 'Soup' })
    call(IpcChannels.updateRecipe, 3, { title: 'Stew' })
    expect(call(IpcChannels.deleteRecipe, 3)).toEqual({ deleted: true, usedIn: [] })
    call(IpcChannels.searchRecipes, { text: 'soup', tags: ['Vegan'] })
    call(IpcChannels.listTags)
    expect(repo.search).toHaveBeenCalledWith({ text: 'soup', tags: ['vegan'], match: 'all' })
    expect(repo.listTags).toHaveBeenCalled()
    expect(repo.list).toHaveBeenCalled()
    expect(repo.get).toHaveBeenCalledWith(3)
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Soup', ingredients: [] })
    )
    expect(repo.update).toHaveBeenCalledWith(3, expect.objectContaining({ title: 'Stew' }))
    expect(repo.delete).toHaveBeenCalledWith(3)
  })

  it.each([
    [IpcChannels.getRecipe, ['3']],
    [IpcChannels.getRecipe, [-1]],
    [IpcChannels.deleteRecipe, [1.5]],
    [IpcChannels.createRecipe, [{ title: '' }]],
    [IpcChannels.createRecipe, ['not an object']],
    [IpcChannels.updateRecipe, [0, { title: 'x' }]],
    [IpcChannels.updateRecipe, [1, { title: 'x', servings: 'four' }]],
    [IpcChannels.searchRecipes, [{ match: 'some' }]],
    [IpcChannels.searchRecipes, ['soup']]
  ])('rejects bad arguments on %s', (channel, args) => {
    const { repo, call } = setup()
    expect(() => call(channel, ...args)).toThrow()
    expect(repo.get).not.toHaveBeenCalled()
    expect(repo.create).not.toHaveBeenCalled()
    expect(repo.update).not.toHaveBeenCalled()
    expect(repo.delete).not.toHaveBeenCalled()
    expect(repo.search).not.toHaveBeenCalled()
  })
})
