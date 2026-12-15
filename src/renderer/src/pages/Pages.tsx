import { BookOpen, Plus, Search, ShoppingBasket } from 'lucide-react'
import { EmptyState } from '@renderer/components/EmptyState'
import { Button } from '@renderer/components/ui/button'

export function RecipesPage() {
  return (
    <EmptyState
      icon={BookOpen}
      title="No recipes yet"
      description="Your recipes are saved on this computer and work without an internet connection."
      action={
        <Button disabled title="Coming in the next phase">
          <Plus className="size-4" aria-hidden />
          Add recipe
        </Button>
      }
    />
  )
}

export function SearchPage() {
  return (
    <EmptyState
      icon={Search}
      title="Search by tag"
      description="Once you have recipes, find them by tag, title or ingredient."
    />
  )
}

export function ShoppingPage() {
  return (
    <EmptyState
      icon={ShoppingBasket}
      title="No shopping lists"
      description="Turn the ingredients from one or more recipes into a shopping list."
    />
  )
}
