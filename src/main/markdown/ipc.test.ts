import { join } from 'node:path'
import { IpcChannels } from '@shared/ipc'
import type { ImportChoice } from '@shared/sharing'
import { openDatabase } from '../db/connection'
import { migrate } from '../db/migrations'
import { createRecipeRepository } from '../recipes/repository'
import { MAX_FILE_BYTES, registerSharingHandlers, type FileDeps } from './ipc'
import { createSharingService } from './service'

function setup(disk: Record<string, string> = {}) {
  const db = openDatabase(':memory:')
  migrate(db)
  const recipes = createRecipeRepository(db)
  const handlers: Record<string, (...args: unknown[]) => unknown> = {}
  const ipcMain = {
    handle: vi.fn((channel: string, fn: (...args: unknown[]) => unknown) => {
      handlers[channel] = fn
    })
  }
  const files = {
    showSaveDialog: vi.fn<FileDeps['showSaveDialog']>(async () => ({ canceled: true })),
    showOpenDialog: vi.fn<FileDeps['showOpenDialog']>(async () => ({
      canceled: true,
      filePaths: []
    })),
    readFile: vi.fn(async (path: string) => {
      if (!(path in disk)) throw new Error('ENOENT')
      return disk[path]!
    }),
    writeFile: vi.fn(async (path: string, content: string) => {
      disk[path] = content
    }),
    fileSize: vi.fn(async (path: string) => disk[path]?.length ?? 0),
    exists: vi.fn((path: string) => path in disk)
  } satisfies FileDeps
  registerSharingHandlers(ipcMain, createSharingService(db, recipes), files)
  const call = (channel: string, ...args: unknown[]) => handlers[channel]!({}, ...args)
  return { db, recipes, files, disk, call }
}

const folder = join('/home', 'cook')

describe('exporting', () => {
  it('saves one recipe where you choose', async () => {
    const { recipes, files, disk, call } = setup()
    const pie = recipes.create({ title: 'Apple pie' })
    await expect(call(IpcChannels.exportRecipes, [pie.id])).resolves.toEqual({
      status: 'canceled'
    })
    expect(files.showSaveDialog).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: 'apple-pie.md' })
    )
    const path = join(folder, 'pie.md')
    files.showSaveDialog.mockResolvedValueOnce({ canceled: false, filePath: path })
    await expect(call(IpcChannels.exportRecipes, [pie.id])).resolves.toEqual({
      status: 'saved',
      count: 1,
      location: path
    })
    expect(disk[path]).toContain('# Apple pie')
  })

  it('saves several recipes into a folder without overwriting files', async () => {
    const { recipes, files, disk, call } = setup({ [join(folder, 'soup.md')]: 'mine' })
    const ids = [recipes.create({ title: 'Soup' }).id, recipes.create({ title: 'soup' }).id]
    await expect(call(IpcChannels.exportRecipes, ids)).resolves.toEqual({ status: 'canceled' })
    files.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [folder] })
    await expect(call(IpcChannels.exportRecipes, ids)).resolves.toEqual({
      status: 'saved',
      count: 2,
      location: folder
    })
    expect(Object.keys(disk).sort()).toEqual(
      ['soup.md', 'soup-2.md', 'soup-3.md'].map((f) => join(folder, f)).sort()
    )
    expect(disk[join(folder, 'soup.md')]).toBe('mine')
  })

  it('refuses bad requests and recipes that are gone', async () => {
    const { call } = setup()
    await expect(call(IpcChannels.exportRecipes, [])).rejects.toThrow()
    await expect(call(IpcChannels.exportRecipes, [5])).rejects.toThrow(
      'These recipes no longer exist'
    )
  })
})

describe('importing', () => {
  const pie = '---\ntitle: Apple pie\n---\n# Apple pie\n\n## Ingredients\n- 6 apples\n'
  const paths = ['pie.md', 'notes.md', 'big.md', 'gone.md', 'tea.md'].map((f) => join(folder, f))

  it('previews the files you pick, then imports the ones you confirm', async () => {
    const { recipes, files, call } = setup({
      [paths[0]!]: pie,
      [paths[1]!]: 'no title',
      [paths[2]!]: 'x'.repeat(MAX_FILE_BYTES + 1),
      [paths[4]!]: '# Tea'
    })
    await expect(call(IpcChannels.chooseImportFiles)).resolves.toBeNull()
    files.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: paths })
    const choice = (await call(IpcChannels.chooseImportFiles)) as ImportChoice
    expect(choice.files.map((f) => [f.key, f.title, f.ingredientCount])).toEqual([
      ['1', 'Apple pie', 1],
      ['2', 'Tea', 0]
    ])
    expect(choice.unreadable).toEqual([
      { fileName: 'notes.md', error: 'This file has no recipe title (a line starting with "# ")' },
      { fileName: 'big.md', error: 'This file is too large to be a recipe' },
      { fileName: 'gone.md', error: 'This file could not be opened' }
    ])
    expect(recipes.list()).toEqual([])

    const result = call(IpcChannels.importRecipes, [{ key: '1' }, { key: '99' }])
    expect(result).toMatchObject({ imported: [{ title: 'Apple pie' }], skipped: [], failed: [] })
    // Files can only be imported once per pick.
    expect(call(IpcChannels.importRecipes, [{ key: '2' }])).toEqual({
      imported: [],
      skipped: [],
      failed: []
    })
    expect(recipes.list().map((r) => r.title)).toEqual(['Apple pie'])
  })

  it('imports a duplicate as a copy when asked', async () => {
    const { recipes, files, call } = setup({ [paths[0]!]: pie })
    recipes.create({ title: 'Apple pie' })
    files.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [paths[0]!] })
    const choice = (await call(IpcChannels.chooseImportFiles)) as ImportChoice
    expect(choice.files[0]!.duplicate).toBe('Apple pie')
    expect(call(IpcChannels.importRecipes, [{ key: '1', asCopy: true }])).toMatchObject({
      imported: [{ title: 'Apple pie (2)' }]
    })
  })

  it('refuses bad import requests', () => {
    const { call } = setup()
    expect(() => call(IpcChannels.importRecipes, [{ key: 1 }])).toThrow()
    expect(() => call(IpcChannels.importRecipes, 'all')).toThrow()
  })
})
