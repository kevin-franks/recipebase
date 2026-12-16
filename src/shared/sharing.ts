import { z } from 'zod'

/** One file chosen for import, as shown before anything is saved. */
export interface ImportPreview {
  /** Identifies the file when importing it. */
  key: string
  fileName: string
  title: string
  ingredientCount: number
  tags: string[]
  /** The title of a recipe you already have with the same name, if any. */
  duplicate: string | null
  /** Included recipes you already have, which will be linked rather than copied. */
  linked: string[]
  /** Included recipes in the file that will be added. */
  added: string[]
  /** Included recipes that are neither in the file nor in your recipes, so are left out. */
  missing: string[]
}

/** A file that could not be read, shown in the preview with the reason. */
export interface UnreadableFile {
  fileName: string
  error: string
}

export interface ImportChoice {
  files: ImportPreview[]
  unreadable: UnreadableFile[]
}

export interface ImportResult {
  imported: { id: number; title: string }[]
  /** Titles left out because you already have them. */
  skipped: string[]
  failed: UnreadableFile[]
}

export type ExportResult =
  { status: 'canceled' } | { status: 'saved'; count: number; location: string }

export const ExportIdsSchema = z.array(z.number().int().positive()).min(1).max(1000)

export const ImportRequestSchema = z
  .array(z.object({ key: z.string().max(100), asCopy: z.boolean().default(false) }))
  .max(1000)

export type ImportRequest = z.input<typeof ImportRequestSchema>
