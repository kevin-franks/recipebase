import { ShoppingBasket } from 'lucide-react'
import { EmptyState } from '@renderer/components/EmptyState'

export function ShoppingPage() {
  return (
    <EmptyState
      icon={ShoppingBasket}
      title="No shopping lists"
      description="Turn the ingredients from one or more recipes into a shopping list."
    />
  )
}
