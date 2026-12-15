import { Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { RecipeSummary, TagCount } from '@shared/recipe'
import { EmptyState } from '@renderer/components/EmptyState'
import { RecipeGrid } from '@renderer/components/RecipeCard'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { cn } from '@renderer/lib/utils'

export const SEARCH_DELAY_MS = 150

interface SearchPageProps {
  initialTags?: string[]
  onOpen: (id: number) => void
}

type Match = 'all' | 'any'

export function SearchPage({ initialTags = [], onOpen }: SearchPageProps) {
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string[]>(initialTags)
  const [match, setMatch] = useState<Match>('all')
  const [tags, setTags] = useState<TagCount[] | null>(null)
  const [results, setResults] = useState<RecipeSummary[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    window.api.tags
      .list()
      .then((list) => active && setTags(list))
      .catch(() => active && setError(true))
    return () => {
      active = false
    }
  }, [])

  // Wait for a short pause in typing before searching.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [text])

  useEffect(() => {
    let active = true
    window.api.recipes
      .search({ text: query, tags: selected, match })
      .then((list) => active && setResults(list))
      .catch(() => active && setError(true))
    return () => {
      active = false
    }
  }, [query, selected, match])

  const toggle = (tag: string) =>
    setSelected((current) =>
      current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]
    )
  const filtering = text.trim() !== '' || selected.length > 0

  if (error) {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        Search is not available right now.
      </p>
    )
  }

  if (
    tags !== null &&
    tags.length === 0 &&
    results !== null &&
    results.length === 0 &&
    !filtering
  ) {
    return (
      <EmptyState
        icon={Search}
        title="Nothing to search yet"
        description="Add some recipes and tags, then find them here by tag, title or ingredient."
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="relative max-w-xl">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          aria-label="Search recipes"
          placeholder="Search by title, ingredient or tag"
          className="pl-9"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />
      </div>

      {tags && tags.length > 0 && (
        <section aria-labelledby="tag-filter-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="tag-filter-heading" className="text-sm font-medium">
              Filter by tag
            </h2>
            {selected.length > 1 && (
              <div
                role="group"
                aria-label="Match"
                className="flex rounded-lg border border-border p-0.5 text-xs"
              >
                {(['all', 'any'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={match === mode}
                    onClick={() => setMatch(mode)}
                    className={cn(
                      'rounded-md px-2 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      match === mode ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
                    )}
                  >
                    {mode === 'all' ? 'All tags' : 'Any tag'}
                  </button>
                ))}
              </div>
            )}
            {filtering && (
              <Button
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => {
                  setText('')
                  setSelected([])
                }}
              >
                <X className="size-3.5" aria-hidden />
                Clear
              </Button>
            )}
          </div>
          <ul className="flex flex-wrap gap-2" aria-label="Tags">
            {tags.map((tag) => {
              const on = selected.includes(tag.name)
              return (
                <li key={tag.name}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(tag.name)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      on
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card hover:bg-accent hover:text-accent-foreground'
                    )}
                  >
                    {tag.name}{' '}
                    <span className={on ? 'opacity-80' : 'text-muted-foreground'}>{tag.count}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {results === null ? (
        <p className="text-sm text-muted-foreground">Searching…</p>
      ) : (
        <section aria-label="Results" className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground" role="status">
            {results.length === 0
              ? 'No recipes match.'
              : `${results.length} ${results.length === 1 ? 'recipe' : 'recipes'}${filtering ? ' found' : ''}`}
          </p>
          {results.length > 0 && (
            <RecipeGrid recipes={results} onOpen={onOpen} label="Search results" />
          )}
        </section>
      )}
    </div>
  )
}
