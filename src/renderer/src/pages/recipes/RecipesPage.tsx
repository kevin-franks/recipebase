import { useState } from 'react'
import type { Recipe } from '@shared/recipe'
import type { ImportChoice } from '@shared/sharing'
import { ExportRecipes } from './ExportRecipes'
import { ImportRecipes } from './ImportRecipes'
import { RecipeDetail } from './RecipeDetail'
import { RecipeForm } from './RecipeForm'
import { RecipeList } from './RecipeList'

type View =
  | { mode: 'list' }
  | { mode: 'detail'; id: number }
  | { mode: 'new' }
  | { mode: 'edit'; recipe: Recipe }
  | { mode: 'export' }
  | { mode: 'import'; choice: ImportChoice }

interface RecipesPageProps {
  /** Opens straight to this recipe, for example when chosen from search results. */
  initialRecipeId?: number
  onTagSelect?: (tag: string) => void
  /** Starts a shopping list from a recipe. */
  onShop?: (id: number) => void
}

export function RecipesPage({ initialRecipeId, onTagSelect, onShop }: RecipesPageProps = {}) {
  const [view, setView] = useState<View>(
    initialRecipeId ? { mode: 'detail', id: initialRecipeId } : { mode: 'list' }
  )
  const [notice, setNotice] = useState<string | null>(null)
  const toList = (message: string | null = null) => {
    setNotice(message)
    setView({ mode: 'list' })
  }
  const toDetail = (id: number) => setView({ mode: 'detail', id })

  async function chooseImport() {
    setNotice(null)
    try {
      const choice = await window.api.sharing.chooseFiles()
      if (choice) setView({ mode: 'import', choice })
    } catch {
      setNotice('The files could not be opened. Please try again.')
    }
  }

  switch (view.mode) {
    case 'list':
      return (
        <RecipeList
          onOpen={toDetail}
          onAdd={() => setView({ mode: 'new' })}
          onImport={() => void chooseImport()}
          onExport={() => setView({ mode: 'export' })}
          notice={notice}
        />
      )
    case 'export':
      return <ExportRecipes onDone={toList} />
    case 'import':
      return <ImportRecipes choice={view.choice} onDone={toList} />
    case 'detail':
      return (
        <RecipeDetail
          key={view.id}
          id={view.id}
          onOpen={toDetail}
          onBack={() => toList()}
          onEdit={(recipe) => setView({ mode: 'edit', recipe })}
          onDeleted={() => toList()}
          onTagSelect={onTagSelect}
          onShop={onShop}
        />
      )
    case 'new':
      return <RecipeForm recipe={null} onSaved={(r) => toDetail(r.id)} onCancel={() => toList()} />
    case 'edit':
      return (
        <RecipeForm
          recipe={view.recipe}
          onSaved={(r) => toDetail(r.id)}
          onCancel={() => toDetail(view.recipe.id)}
        />
      )
  }
}
