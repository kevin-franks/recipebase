import { useState } from 'react'
import { Sidebar } from './components/Sidebar'
import { NAV_ITEMS, type PageId } from './components/navigation'
import { useTheme } from './hooks/useTheme'
import { SearchPage, ShoppingPage } from './pages/Pages'
import { RecipesPage } from './pages/recipes/RecipesPage'
import { SettingsPage } from './pages/SettingsPage'

const PAGES: Record<PageId, () => React.JSX.Element> = {
  recipes: RecipesPage,
  search: SearchPage,
  shopping: ShoppingPage,
  settings: SettingsPage
}

export function App() {
  const [page, setPage] = useState<PageId>('recipes')
  const { theme, setTheme } = useTheme()
  const Page = PAGES[page]
  const title = NAV_ITEMS.find((item) => item.id === page)?.label

  return (
    <div className="flex h-full">
      <Sidebar current={page} onNavigate={setPage} theme={theme} onThemeChange={setTheme} />
      <main className="flex flex-1 flex-col gap-6 overflow-y-auto p-8">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <Page />
      </main>
    </div>
  )
}
