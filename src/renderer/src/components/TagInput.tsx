import { X } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import { normalizeTag } from '@shared/recipe'
import { cn } from '@renderer/lib/utils'
import { fieldClass } from './ui/input'
import { chipClass } from './TagChips'

interface TagInputProps {
  id?: string
  value: string[]
  onChange: (tags: string[]) => void
  suggestions: string[]
  invalid?: boolean
  describedBy?: string
}

const MAX_SUGGESTIONS = 8

/** Chips plus a text box; Enter or comma adds a tag, and existing tags are suggested as you type. */
export function TagInput({
  id,
  value,
  onChange,
  suggestions,
  invalid,
  describedBy
}: TagInputProps) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const listId = useId()

  const query = normalizeTag(text)
  const matches = suggestions
    .filter((tag) => !value.includes(tag) && (query === '' || tag.includes(query)))
    .sort((a, b) => Number(!a.startsWith(query)) - Number(!b.startsWith(query)))
    .slice(0, MAX_SUGGESTIONS)
  const showList = open && matches.length > 0

  function add(raw: string) {
    const tag = normalizeTag(raw)
    if (tag !== '' && !value.includes(tag)) onChange([...value, tag])
    setText('')
    setActive(-1)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'Enter':
      case ',':
        if (text !== '' || (showList && active >= 0)) {
          event.preventDefault()
          add(showList && active >= 0 ? matches[active]! : text)
        }
        break
      case 'ArrowDown':
        event.preventDefault()
        setOpen(true)
        setActive((i) => Math.min(i + 1, matches.length - 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive((i) => Math.max(i - 1, -1))
        break
      case 'Escape':
        setOpen(false)
        setActive(-1)
        break
      case 'Backspace':
        if (text === '' && value.length > 0) onChange(value.slice(0, -1))
        break
    }
  }

  return (
    <div className="relative">
      <div
        className={cn(fieldClass, 'flex min-h-9 flex-wrap items-center gap-1.5 py-1.5')}
        aria-invalid={invalid ? true : undefined}
      >
        {value.map((tag) => (
          <span key={tag} className={chipClass}>
            {tag}
            <button
              type="button"
              className="rounded-full hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`Remove tag ${tag}`}
              onClick={() => onChange(value.filter((t) => t !== tag))}
            >
              <X className="size-3" aria-hidden />
            </button>
          </span>
        ))}
        <input
          id={id}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          aria-describedby={describedBy}
          className="min-w-24 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          placeholder={value.length === 0 ? 'Add tags like dinner or vegan' : undefined}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setOpen(true)
            setActive(-1)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            if (text.trim() !== '') add(text)
            setOpen(false)
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Tag suggestions"
          className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-border bg-card py-1 shadow-lg"
        >
          {matches.map((tag, index) => (
            <li
              key={tag}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className={cn(
                'cursor-pointer px-3 py-1.5 text-sm',
                index === active ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'
              )}
              // mousedown keeps focus in the input, so the blur handler does not add the half-typed text.
              onMouseDown={(e) => {
                e.preventDefault()
                add(tag)
              }}
            >
              {tag}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
