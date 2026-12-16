import { vi } from 'vitest'
import type { RecipeBaseApi } from '@shared/ipc'
import type { RecipeInput } from '@shared/recipe'
// UI tests use the real repository on an in-memory database, so the fake behaves exactly like
// the app: same validation, search, components and errors.
import { openDatabase } from '../../../main/db/connection'
import { migrate } from '../../../main/db/migrations'
import { createRecipeRepository } from '../../../main/recipes/repository'
import { createShoppingRepository } from '../../../main/shopping/repository'
import { createSettingsRepository } from '../../../main/settings/repository'
import type { SettingsUpdate } from '@shared/settings'
import type { ExportResult, ImportChoice, ImportRequest, ImportResult } from '@shared/sharing'
import { registerSharingHandlers, type FileDeps } from '../../../main/markdown/ipc'
import { createSharingService } from '../../../main/markdown/service'
import { AddRecipesSchema, type ListRecipeInput, type ShoppingListInput } from '@shared/shopping'

/** Runs `work` the way an IPC call would: async, with errors reworded as Electron does. */
async function ipc<T>(channel: string, work: () => T | Promise<T>): Promise<T> {
  try {
    return structuredClone(await work())
  } catch (error) {
    const { name, message } = error as Error
    throw new Error(`Error invoking remote method '${channel}': ${name}: ${message}`)
  }
}

/** An in-memory stand-in for the preload API, so UI tests run without Electron. */
export function createFakeApi(seed: RecipeInput[] = []) {
  const db = openDatabase(':memory:')
  migrate(db)
  const repo = createRecipeRepository(db)
  const settings = createSettingsRepository(db)
  const lists = createShoppingRepository(db, () => settings.get().units)
  seed.forEach((input) => repo.create(input))

  // Files and dialogs: tests set what the next dialog returns and read what was written.
  const files = {
    disk: {} as Record<string, string>,
    /** Where the next save dialog saves, or null to cancel it. */
    savePath: null as string | null,
    /** What the next open dialog picks, or null to cancel it. */
    openPaths: null as string[] | null
  }
  const fileDeps: FileDeps = {
    showSaveDialog: async () =>
      files.savePath ? { canceled: false, filePath: files.savePath } : { canceled: true },
    showOpenDialog: async () =>
      files.openPaths
        ? { canceled: false, filePaths: files.openPaths }
        : { canceled: true, filePaths: [] },
    readFile: async (path) => files.disk[path]!,
    writeFile: async (path, content) => {
      files.disk[path] = content
    },
    fileSize: async (path) => files.disk[path]!.length,
    exists: (path) => path in files.disk
  }
  const handlers: Record<string, (...args: unknown[]) => unknown> = {}
  registerSharingHandlers(
    {
      handle: (channel: string, fn: (...args: unknown[]) => unknown) => (handlers[channel] = fn)
    } as never,
    createSharingService(db, repo),
    fileDeps
  )
  const handle = <T>(channel: string, ...args: unknown[]) =>
    ipc(channel, () => handlers[channel]!({}, ...args) as T | Promise<T>)

  const api = {
    getAppInfo: vi.fn(async () => ({ name: 'RecipeBase', version: '0.1.0', platform: 'darwin' })),
    recipes: {
      list: vi.fn(() => ipc('recipes:list', () => repo.list())),
      search: vi.fn((query: Parameters<typeof repo.search>[0]) =>
        ipc('recipes:search', () => repo.search(query))
      ),
      get: vi.fn((id: number) => ipc('recipes:get', () => repo.get(id))),
      create: vi.fn((input: RecipeInput) => ipc('recipes:create', () => repo.create(input))),
      update: vi.fn((id: number, input: RecipeInput) =>
        ipc('recipes:update', () => repo.update(id, input))
      ),
      delete: vi.fn((id: number) => ipc('recipes:delete', () => repo.delete(id)))
    },
    tags: {
      list: vi.fn(() => ipc('tags:list', () => repo.listTags()))
    },
    shopping: {
      list: vi.fn(() => ipc('shopping:list', () => lists.list())),
      get: vi.fn((id: number) => ipc('shopping:get', () => lists.get(id))),
      create: vi.fn((input: ShoppingListInput) =>
        ipc('shopping:create', () => lists.create(input))
      ),
      rename: vi.fn((id: number, name: string) =>
        ipc('shopping:rename', () => lists.rename(id, name))
      ),
      delete: vi.fn((id: number) => ipc('shopping:delete', () => lists.delete(id))),
      addRecipes: vi.fn((id: number, recipes: ListRecipeInput[]) =>
        ipc('shopping:add-recipes', () => lists.addRecipes(id, AddRecipesSchema.parse(recipes)))
      ),
      addItem: vi.fn((id: number, text: string) =>
        ipc('shopping:add-item', () => lists.addItem(id, text))
      ),
      setChecked: vi.fn((itemId: number, checked: boolean) =>
        ipc('shopping:set-checked', () => lists.setChecked(itemId, checked))
      ),
      deleteItem: vi.fn((itemId: number) =>
        ipc('shopping:delete-item', () => lists.deleteItem(itemId))
      ),
      clearChecked: vi.fn((id: number) =>
        ipc('shopping:clear-checked', () => lists.clearChecked(id))
      )
    },
    settings: {
      get: vi.fn(() => ipc('settings:get', () => settings.get())),
      update: vi.fn((changes: SettingsUpdate) =>
        ipc('settings:update', () => settings.update(changes))
      )
    },
    sharing: {
      export: vi.fn((ids: number[]) => handle<ExportResult>('sharing:export', ids)),
      chooseFiles: vi.fn(() => handle<ImportChoice | null>('sharing:choose-import')),
      import: vi.fn((request: ImportRequest) => handle<ImportResult>('sharing:import', request))
    },
    copyText: vi.fn(async (_text: string) => {})
  } satisfies RecipeBaseApi

  window.api = api
  return Object.assign(api, { files })
}
