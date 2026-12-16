import { useState } from 'react'
import type { ImportChoice, ImportPreview, ImportResult } from '@shared/sharing'
import { Button } from '@renderer/components/ui/button'
import { listTitles } from './RecipeDetail'

interface ImportRecipesProps {
  choice: ImportChoice
  onDone: (message: string | null) => void
}

type Decision = 'import' | 'copy' | 'skip'

/** "Imported 2 recipes. Skipped Apple pie, which you already have." */
export function importMessage(result: ImportResult): string {
  const parts: string[] = []
  const count = result.imported.length
  parts.push(count === 1 ? 'Imported 1 recipe.' : `Imported ${count} recipes.`)
  if (result.skipped.length > 0) {
    parts.push(`Skipped ${listTitles(result.skipped)}, which you already have.`)
  }
  for (const failure of result.failed) {
    parts.push(`${failure.fileName} could not be imported: ${failure.error}.`)
  }
  return parts.join(' ')
}

function notes(file: ImportPreview): string[] {
  const lines: string[] = []
  if (file.added.length > 0) lines.push(`Also adds ${listTitles(file.added)}`)
  if (file.linked.length > 0) {
    lines.push(`Uses your ${listTitles(file.linked)} instead of adding another copy`)
  }
  if (file.missing.length > 0) {
    lines.push(`Leaves out ${listTitles(file.missing)}, which is not in the file`)
  }
  return lines
}

/** Shows what the chosen files contain, and imports the ones you keep. */
export function ImportRecipes({ choice, onDone }: ImportRecipesProps) {
  const [decisions, setDecisions] = useState<Record<string, Decision>>(() =>
    Object.fromEntries(choice.files.map((f) => [f.key, f.duplicate ? 'skip' : 'import']))
  )
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const chosen = choice.files.filter((f) => decisions[f.key] !== 'skip')

  async function save() {
    setSaving(true)
    setProblem(null)
    try {
      const result = await window.api.sharing.import(
        chosen.map((f) => ({ key: f.key, asCopy: decisions[f.key] === 'copy' }))
      )
      onDone(importMessage(result))
    } catch {
      setProblem('The recipes could not be imported. Please try again.')
      setSaving(false)
    }
  }

  const decide = (key: string, decision: Decision) =>
    setDecisions((current) => ({ ...current, [key]: decision }))

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">Import recipes</h2>
        <p className="text-sm text-muted-foreground">
          Check what each file contains. Nothing is saved until you import.
        </p>
      </div>

      {choice.files.length > 0 && (
        <ul aria-label="Recipes to import" className="flex flex-col gap-3">
          {choice.files.map((file) => (
            <li
              key={file.key}
              className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-col">
                  <span className="font-semibold">{file.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {file.fileName} · {file.ingredientCount}{' '}
                    {file.ingredientCount === 1 ? 'ingredient' : 'ingredients'}
                    {file.tags.length > 0 && ` · ${file.tags.join(', ')}`}
                  </span>
                </div>
                {file.duplicate ? (
                  <select
                    aria-label={`What to do with ${file.title}`}
                    className="h-9 rounded-lg border border-border bg-card px-2 text-sm"
                    value={decisions[file.key]}
                    onChange={(e) => decide(file.key, e.target.value as Decision)}
                  >
                    <option value="skip">Skip it</option>
                    <option value="copy">Import as a copy</option>
                  </select>
                ) : (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      aria-label={`Import ${file.title}`}
                      checked={decisions[file.key] === 'import'}
                      onChange={(e) => decide(file.key, e.target.checked ? 'import' : 'skip')}
                    />
                    Import
                  </label>
                )}
              </div>
              {file.duplicate && (
                <p className="text-sm text-amber-700 dark:text-amber-400">
                  You already have a recipe called “{file.duplicate}”.
                </p>
              )}
              {notes(file).map((note) => (
                <p key={note} className="text-sm text-muted-foreground">
                  {note}.
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}

      {choice.unreadable.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Files that can’t be imported</h3>
          <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
            {choice.unreadable.map((file, index) => (
              <li key={`${file.fileName}-${index}`}>
                <span className="font-medium text-foreground">{file.fileName}</span>: {file.error}.
              </li>
            ))}
          </ul>
        </div>
      )}

      {problem && (
        <p role="alert" className="text-sm text-red-600">
          {problem}
        </p>
      )}
      <div className="flex gap-2">
        <Button onClick={save} disabled={saving || chosen.length === 0}>
          {chosen.length === 1 ? 'Import 1 recipe' : `Import ${chosen.length} recipes`}
        </Button>
        <Button variant="outline" onClick={() => onDone(null)}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
