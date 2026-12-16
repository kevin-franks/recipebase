import type { IpcMain, OpenDialogOptions, SaveDialogOptions } from 'electron'
import { basename, extname, join } from 'node:path'
import { IpcChannels } from '@shared/ipc'
import { USER_ERROR_NAME } from '@shared/recipe'
import {
  ExportIdsSchema,
  ImportRequestSchema,
  type ExportResult,
  type ImportChoice
} from '@shared/sharing'
import { importAll, type PendingFile, type SharingService } from './service'

/** The file system and dialogs, passed in so tests can stand in for them. */
export interface FileDeps {
  showSaveDialog(options: SaveDialogOptions): Promise<{ canceled: boolean; filePath?: string }>
  showOpenDialog(options: OpenDialogOptions): Promise<{ canceled: boolean; filePaths: string[] }>
  readFile(path: string): Promise<string>
  writeFile(path: string, content: string): Promise<void>
  fileSize(path: string): Promise<number>
  exists(path: string): boolean
}

/** Recipe files bigger than this are not read; real recipes are a few kilobytes. */
export const MAX_FILE_BYTES = 1024 * 1024

const MARKDOWN_FILTERS = [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }]

class SharingError extends Error {
  override name = USER_ERROR_NAME
}

/** A name in `folder` that no file has yet: apple-pie.md, then apple-pie-2.md, … */
function freePath(deps: FileDeps, folder: string, fileName: string): string {
  const stem = basename(fileName, extname(fileName))
  let path = join(folder, fileName)
  for (let n = 2; deps.exists(path); n++) path = join(folder, `${stem}-${n}.md`)
  return path
}

/** Registers export and import. Files are only read when you pick them in an open dialog. */
export function registerSharingHandlers(
  ipcMain: Pick<IpcMain, 'handle'>,
  service: SharingService,
  deps: FileDeps
) {
  // Files picked in the last open dialog. Import only ever reads from these.
  let pending = new Map<string, PendingFile>()

  ipcMain.handle(IpcChannels.exportRecipes, async (_event, ids: unknown): Promise<ExportResult> => {
    const files = service.exportFiles(ExportIdsSchema.parse(ids))
    if (files.length === 0) throw new SharingError('These recipes no longer exist')

    if (files.length === 1) {
      const [file] = files as [(typeof files)[number]]
      const choice = await deps.showSaveDialog({
        title: 'Export recipe',
        defaultPath: file.fileName,
        filters: MARKDOWN_FILTERS
      })
      if (choice.canceled || !choice.filePath) return { status: 'canceled' }
      await deps.writeFile(choice.filePath, file.content)
      return { status: 'saved', count: 1, location: choice.filePath }
    }

    const choice = await deps.showOpenDialog({
      title: 'Choose a folder for the recipes',
      buttonLabel: 'Export here',
      properties: ['openDirectory', 'createDirectory']
    })
    const folder = choice.filePaths[0]
    if (choice.canceled || !folder) return { status: 'canceled' }
    for (const file of files)
      await deps.writeFile(freePath(deps, folder, file.fileName), file.content)
    return { status: 'saved', count: files.length, location: folder }
  })

  ipcMain.handle(IpcChannels.chooseImportFiles, async (): Promise<ImportChoice | null> => {
    const choice = await deps.showOpenDialog({
      title: 'Import recipes',
      properties: ['openFile', 'multiSelections'],
      filters: MARKDOWN_FILTERS
    })
    if (choice.canceled || choice.filePaths.length === 0) return null

    pending = new Map()
    const result: ImportChoice = { files: [], unreadable: [] }
    for (const path of choice.filePaths) {
      const fileName = basename(path)
      try {
        if ((await deps.fileSize(path)) > MAX_FILE_BYTES) {
          result.unreadable.push({ fileName, error: 'This file is too large to be a recipe' })
          continue
        }
        const read = service.read(fileName, await deps.readFile(path))
        if ('error' in read) {
          result.unreadable.push(read)
          continue
        }
        const key = String(pending.size + 1)
        pending.set(key, read)
        result.files.push(service.preview(read, key))
      } catch {
        result.unreadable.push({ fileName, error: 'This file could not be opened' })
      }
    }
    return result
  })

  ipcMain.handle(IpcChannels.importRecipes, (_event, request: unknown) => {
    const choices = ImportRequestSchema.parse(request).flatMap(({ key, asCopy }) => {
      const file = pending.get(key)
      return file ? [{ file, asCopy }] : []
    })
    pending = new Map()
    return importAll(service, choices)
  })
}
