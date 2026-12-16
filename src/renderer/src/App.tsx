import { useState } from 'react'
import { Sidebar } from './components/Sidebar'
import { NAV_ITEMS, type PageId } from './components/navigation'
import { useTheme } from './hooks/useTheme'
import { UnitsProvider } from './hooks/useUnits'
import { RecipesPage } from './pages/recipes/RecipesPage'
import { SearchPage } from './pages/search/SearchPage'
import { ShoppingPage } from './pages/shopping/ShoppingPage'
import { SettingsPage } from './pages/SettingsPage'

interface Location {
  page: PageId
  /** Changes on every navigation, so a page opened again starts fresh. */
  visit: number
  recipeId?: number
  tags?: string[]
}

export function App() {
  const [location, setLocation] = useState<Location>({ page: 'recipes', visit: 0 })
  const { theme, setTheme } = useTheme()
  const go = (next: Omit<Location, 'visit'>) =>
    setLocation((l) => ({ ...next, visit: l.visit + 1 }))
  const title = NAV_ITEMS.find((item) => item.id === location.page)?.label

  function renderPage() {
    switch (location.page) {
      case 'recipes':
        return (
          <RecipesPage
            key={location.visit}
            initialRecipeId={location.recipeId}
            onTagSelect={(tag) => go({ page: 'search', tags: [tag] })}
            onShop={(id) => go({ page: 'shopping', recipeId: id })}
          />
        )
      case 'search':
        return (
          <SearchPage
            key={location.visit}
            initialTags={location.tags}
            onOpen={(id) => go({ page: 'recipes', recipeId: id })}
          />
        )
      case 'shopping':
        return <ShoppingPage key={location.visit} initialRecipeId={location.recipeId} />
      case 'settings':
        return <SettingsPage />
    }
  }

  return (
    <UnitsProvider>
      <div className="flex h-full print:block print:h-auto">
        <Sidebar
          current={location.page}
          onNavigate={(page) => go({ page })}
          theme={theme}
          onThemeChange={setTheme}
        />
        <main className="flex flex-1 flex-col gap-6 overflow-y-auto p-8 print:overflow-visible print:p-0">
          <h1 className="text-2xl font-semibold tracking-tight print:hidden">{title}</h1>
          {renderPage()}
        </main>
      </div>
    </UnitsProvider>
  )
}
