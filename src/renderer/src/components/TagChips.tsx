import { cn } from '@renderer/lib/utils'

export const chipClass =
  'inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground'

interface TagChipsProps {
  tags: string[]
  className?: string
  /** When given, each tag is a button that calls this with its name. */
  onSelect?: (tag: string) => void
}

export function TagChips({ tags, className, onSelect }: TagChipsProps) {
  if (tags.length === 0) return null
  return (
    <ul className={cn('flex flex-wrap gap-1.5', className)} aria-label="Tags">
      {tags.map((tag) => (
        <li key={tag}>
          {onSelect ? (
            <button
              type="button"
              className={cn(
                chipClass,
                'transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
              )}
              onClick={() => onSelect(tag)}
              aria-label={`Show recipes tagged ${tag}`}
            >
              {tag}
            </button>
          ) : (
            <span className={chipClass}>{tag}</span>
          )}
        </li>
      ))}
    </ul>
  )
}
