import { BookOpen, Search, Settings, ShoppingBasket, type LucideIcon } from 'lucide-react'

export type PageId = 'recipes' | 'search' | 'shopping' | 'settings'

export interface NavItem {
  id: PageId
  label: string
  icon: LucideIcon
}

export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'recipes', label: 'Recipes', icon: BookOpen },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'shopping', label: 'Shopping lists', icon: ShoppingBasket },
  { id: 'settings', label: 'Settings', icon: Settings }
]
