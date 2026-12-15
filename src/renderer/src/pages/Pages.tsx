import { Search, ShoppingBasket } from 'lucide-react'
import { EmptyState } from '@renderer/components/EmptyState'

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
