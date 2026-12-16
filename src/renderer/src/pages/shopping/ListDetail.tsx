import { ArrowLeft, Copy, Pencil, Plus, Printer, Trash2, X } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { userErrorMessage } from '@shared/recipe'
import {
  AISLES,
  itemLabel,
  listToText,
  recipeLabel,
  type ShoppingItem,
  type ShoppingList
} from '@shared/shopping'
import { Button } from '@renderer/components/ui/button'
import { ConfirmDialog } from '@renderer/components/ui/dialog'
import { Input } from '@renderer/components/ui/input'
import { cn } from '@renderer/lib/utils'
import { useUnits } from '@renderer/hooks/useUnits'

interface ListDetailProps {
  id: number
  onBack: () => void
  onAddRecipes: (list: ShoppingList) => void
  onDeleted: () => void
}

type State =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error' }
  | { status: 'ready'; list: ShoppingList }

/** Unchecked items first, so what is left to buy stays at the top of each aisle. */
function byAisle(items: ShoppingItem[]): [string, ShoppingItem[]][] {
  return AISLES.map((aisle): [string, ShoppingItem[]] => [
    aisle,
    items
      .filter((item) => item.aisle === aisle)
      .sort((a, b) => Number(a.checked) - Number(b.checked))
  ]).filter(([, group]) => group.length > 0)
}

export function ListDetail({ id, onBack, onAddRecipes, onDeleted }: ListDetailProps) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [newItem, setNewItem] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const itemId = useId()
  const { units } = useUnits()

  useEffect(() => {
    let active = true
    window.api.shopping
      .get(id)
      .then((list) => active && setState(list ? { status: 'ready', list } : { status: 'missing' }))
      .catch(() => active && setState({ status: 'error' }))
    return () => {
      active = false
    }
  }, [id])

  const back = (
    <Button variant="ghost" className="self-start print:hidden" onClick={onBack}>
      <ArrowLeft className="size-4" aria-hidden />
      All lists
    </Button>
  )

  if (state.status === 'loading')
    return <p className="text-sm text-muted-foreground">Loading list…</p>
  if (state.status !== 'ready') {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <p role="alert" className="text-sm text-muted-foreground">
          {state.status === 'missing'
            ? 'This shopping list no longer exists.'
            : 'This shopping list could not be loaded.'}
        </p>
      </div>
    )
  }

  const { list } = state
  const checkedCount = list.items.filter((item) => item.checked).length

  /** Runs a change and shows the list it returns, or says why it failed. */
  async function change(work: () => Promise<ShoppingList>): Promise<boolean> {
    setProblem(null)
    try {
      setState({ status: 'ready', list: await work() })
      return true
    } catch (error) {
      setProblem(userErrorMessage(error) ?? 'That change could not be saved. Please try again.')
      return false
    }
  }

  async function addItem(event: FormEvent) {
    event.preventDefault()
    if (newItem.trim() === '') return
    if (await change(() => window.api.shopping.addItem(list.id, newItem))) setNewItem('')
  }

  async function rename(event: FormEvent, text: string) {
    event.preventDefault()
    const name = text.trim()
    if (name === '') {
      setProblem('Give the list a name')
      return
    }
    if (await change(() => window.api.shopping.rename(list.id, name))) setRenaming(null)
  }

  async function copy() {
    setProblem(null)
    try {
      await window.api.copyText(listToText(list, units))
      setNotice('Copied the list as text')
    } catch {
      setProblem('The list could not be copied.')
    }
  }

  async function remove() {
    try {
      await window.api.shopping.delete(list.id)
      setConfirming(false)
      onDeleted()
    } catch {
      setConfirming(false)
      setProblem('The list could not be deleted. Please try again.')
    }
  }

  return (
    <article className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        {back}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => onAddRecipes(list)}>
            <Plus className="size-4" aria-hidden />
            Add recipes
          </Button>
          <Button variant="outline" onClick={copy}>
            <Copy className="size-4" aria-hidden />
            Copy
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden />
            Print
          </Button>
          <Button variant="outline" onClick={() => setConfirming(true)}>
            <Trash2 className="size-4" aria-hidden />
            Delete
          </Button>
        </div>
      </div>

      <header className="flex flex-col gap-2">
        {renaming === null ? (
          <div className="flex items-center gap-2">
            <h2 className="text-3xl font-semibold tracking-tight">{list.name}</h2>
            <Button
              variant="ghost"
              size="icon"
              className="print:hidden"
              aria-label="Rename list"
              onClick={() => setRenaming(list.name)}
            >
              <Pencil className="size-4" aria-hidden />
            </Button>
          </div>
        ) : (
          <form onSubmit={(event) => rename(event, renaming)} className="flex items-center gap-2">
            <Input
              aria-label="List name"
              className="max-w-sm"
              maxLength={100}
              value={renaming}
              onChange={(e) => setRenaming(e.target.value)}
              autoFocus
            />
            <Button type="submit">Save</Button>
            <Button type="button" variant="ghost" onClick={() => setRenaming(null)}>
              Cancel
            </Button>
          </form>
        )}
        {list.recipes.length > 0 && (
          <p className="text-sm text-muted-foreground">
            For {list.recipes.map((r) => recipeLabel(r)).join(', ')}
          </p>
        )}
        <p className="text-sm text-muted-foreground print:hidden">
          {checkedCount} of {list.items.length} {list.items.length === 1 ? 'item' : 'items'} checked
          off
        </p>
      </header>

      <p role="status" className="text-sm text-muted-foreground empty:hidden print:hidden">
        {notice}
      </p>
      {problem && (
        <p role="alert" className="text-sm text-red-600 print:hidden">
          {problem}
        </p>
      )}

      <form onSubmit={addItem} className="flex gap-2 print:hidden">
        <label htmlFor={itemId} className="sr-only">
          Add an item
        </label>
        <Input
          id={itemId}
          placeholder="Add an item, like 2 cups milk"
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
        />
        <Button type="submit" variant="outline">
          <Plus className="size-4" aria-hidden />
          Add
        </Button>
      </form>

      {list.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          This list is empty. Add recipes or type items above.
        </p>
      ) : (
        byAisle(list.items).map(([aisle, items]) => (
          <section key={aisle} aria-label={aisle} className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              {aisle}
            </h3>
            <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
              {items.map((item) => {
                const label = itemLabel(item, units)
                return (
                  <li key={item.id} className="flex items-center gap-3 px-3 py-2">
                    <label className="flex flex-1 items-start gap-3 text-sm">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-primary"
                        checked={item.checked}
                        onChange={(e) =>
                          void change(() =>
                            window.api.shopping.setChecked(item.id, e.target.checked)
                          )
                        }
                      />
                      <span className="flex flex-col">
                        <span className={cn(item.checked && 'text-muted-foreground line-through')}>
                          {label}
                        </span>
                        {item.sources.length > 0 && (
                          <span className="text-xs text-muted-foreground">
                            {item.sources.join(', ')}
                          </span>
                        )}
                      </span>
                    </label>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 print:hidden"
                      aria-label={`Remove ${label}`}
                      onClick={() => void change(() => window.api.shopping.deleteItem(item.id))}
                    >
                      <X className="size-4" aria-hidden />
                    </Button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))
      )}

      {checkedCount > 0 && (
        <Button
          variant="outline"
          className="self-start print:hidden"
          onClick={() => void change(() => window.api.shopping.clearChecked(list.id))}
        >
          Remove checked items
        </Button>
      )}

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete this shopping list?"
        description={`"${list.name}" will be removed from this computer. Your recipes stay as they are.`}
      >
        <Button variant="outline" onClick={() => setConfirming(false)}>
          Cancel
        </Button>
        <Button variant="destructive" onClick={remove}>
          Delete list
        </Button>
      </ConfirmDialog>
    </article>
  )
}
