import { useState } from 'react'
import { Sidebar } from './components/Sidebar'
import { NAV_ITEMS, type PageId } from './components/navigation'
import { useTheme } from './hooks/useTheme'
import { ShoppingPage } from './pages/Pages'
import { RecipesPage } from './pages/recipes/RecipesPage'
import { SearchPage } from './pages/search/SearchPage'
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
        return <ShoppingPage />
      case 'settings':
        return <SettingsPage />
    }
  }

  return (
    <div className="flex h-full">
      <Sidebar
        current={location.page}
        onNavigate={(page) => go({ page })}
        theme={theme}
        onThemeChange={setTheme}
      />
      <main className="flex flex-1 flex-col gap-6 overflow-y-auto p-8">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {renderPage()}
      </main>
    </div>
  )
}
