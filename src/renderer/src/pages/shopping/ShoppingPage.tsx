import { Plus, ShoppingBasket } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ShoppingList, ShoppingListSummary } from '@shared/shopping'
import { EmptyState } from '@renderer/components/EmptyState'
import { Button } from '@renderer/components/ui/button'
import { ListDetail } from './ListDetail'
import { ListForm } from './ListForm'

type View =
  | { mode: 'index' }
  | { mode: 'new'; recipeId?: number }
  | { mode: 'detail'; id: number }
  | { mode: 'add'; list: ShoppingList }

interface ShoppingPageProps {
  /** Starts a new list with this recipe picked, for example from a recipe's page. */
  initialRecipeId?: number
}

export function ShoppingPage({ initialRecipeId }: ShoppingPageProps = {}) {
  const [view, setView] = useState<View>(
    initialRecipeId ? { mode: 'new', recipeId: initialRecipeId } : { mode: 'index' }
  )
  const toIndex = () => setView({ mode: 'index' })
  const toDetail = (list: ShoppingList) => setView({ mode: 'detail', id: list.id })

  switch (view.mode) {
    case 'index':
      return (
        <ListIndex
          onNew={() => setView({ mode: 'new' })}
          onOpen={(id) => setView({ mode: 'detail', id })}
        />
      )
    case 'new':
      return (
        <ListForm
          mode="new"
          initialRecipeId={view.recipeId}
          onSaved={toDetail}
          onCancel={toIndex}
        />
      )
    case 'add':
      return (
        <ListForm
          mode="add"
          list={view.list}
          onSaved={toDetail}
          onCancel={() => toDetail(view.list)}
        />
      )
    case 'detail':
      return (
        <ListDetail
          key={view.id}
          id={view.id}
          onBack={toIndex}
          onAddRecipes={(list) => setView({ mode: 'add', list })}
          onDeleted={toIndex}
        />
      )
  }
}

function ListIndex({ onNew, onOpen }: { onNew: () => void; onOpen: (id: number) => void }) {
  const [lists, setLists] = useState<ShoppingListSummary[] | null | 'error'>(null)

  useEffect(() => {
    let active = true
    window.api.shopping
      .list()
      .then((result) => active && setLists(result))
      .catch(() => active && setLists('error'))
    return () => {
      active = false
    }
  }, [])

  if (lists === 'error') {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        Your shopping lists could not be loaded.
      </p>
    )
  }
  if (lists === null) return <p className="text-sm text-muted-foreground">Loading lists…</p>

  const newButton = (
    <Button onClick={onNew}>
      <Plus className="size-4" aria-hidden />
      New shopping list
    </Button>
  )

  if (lists.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBasket}
        title="No shopping lists"
        description="Pick one or more recipes and their ingredients become one list, with matching items added together."
        action={newButton}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {lists.length} {lists.length === 1 ? 'list' : 'lists'}
        </p>
        {newButton}
      </div>
      <ul aria-label="Shopping lists" className="grid gap-3 sm:grid-cols-2">
        {lists.map((list) => (
          <li key={list.id}>
            <button
              type="button"
              onClick={() => onOpen(list.id)}
              className="flex w-full flex-col gap-1 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="font-semibold">{list.name}</span>
              <span className="text-sm text-muted-foreground">
                {list.checkedCount} of {list.itemCount} {list.itemCount === 1 ? 'item' : 'items'}{' '}
                checked off
              </span>
              {list.recipes.length > 0 && (
                <span className="line-clamp-1 text-sm text-muted-foreground">
                  For {list.recipes.join(', ')}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
