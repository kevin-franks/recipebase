import { useState } from 'react'
import type { Recipe } from '@shared/recipe'
import { RecipeDetail } from './RecipeDetail'
import { RecipeForm } from './RecipeForm'
import { RecipeList } from './RecipeList'

type View =
  | { mode: 'list' }
  | { mode: 'detail'; id: number }
  | { mode: 'new' }
  | { mode: 'edit'; recipe: Recipe }

export function RecipesPage() {
  const [view, setView] = useState<View>({ mode: 'list' })
  const toList = () => setView({ mode: 'list' })
  const toDetail = (id: number) => setView({ mode: 'detail', id })

  switch (view.mode) {
    case 'list':
      return <RecipeList onOpen={toDetail} onAdd={() => setView({ mode: 'new' })} />
    case 'detail':
      return (
        <RecipeDetail
          id={view.id}
          onBack={toList}
          onEdit={(recipe) => setView({ mode: 'edit', recipe })}
          onDeleted={toList}
        />
      )
    case 'new':
      return <RecipeForm recipe={null} onSaved={(r) => toDetail(r.id)} onCancel={toList} />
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
