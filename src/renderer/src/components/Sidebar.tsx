import { ChefHat } from 'lucide-react'
import { cn } from '@renderer/lib/utils'
import { NAV_ITEMS, type PageId } from './navigation'
import { ThemeToggle } from './ThemeToggle'
import type { Theme } from '@renderer/lib/theme'

interface SidebarProps {
  current: PageId
  onNavigate: (page: PageId) => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
}

export function Sidebar({ current, onNavigate, theme, onThemeChange }: SidebarProps) {
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-muted/50 p-4 print:hidden">
      <div className="mb-6 flex items-center gap-2 px-2">
        <ChefHat className="size-6 text-primary" aria-hidden />
        <span className="text-lg font-semibold tracking-tight">RecipeBase</span>
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onNavigate(id)}
            aria-current={current === id ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              current === id && 'bg-accent text-accent-foreground'
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </nav>
      <ThemeToggle theme={theme} onChange={onThemeChange} />
    </aside>
  )
}
