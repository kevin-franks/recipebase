import { Monitor, Moon, Sun } from 'lucide-react'
import { Button } from './ui/button'
import { nextTheme, type Theme } from '@renderer/lib/theme'

const LABELS: Record<Theme, string> = { light: 'Light', dark: 'Dark', system: 'System' }
const ICONS = { light: Sun, dark: Moon, system: Monitor }

interface ThemeToggleProps {
  theme: Theme
  onChange: (theme: Theme) => void
}

export function ThemeToggle({ theme, onChange }: ThemeToggleProps) {
  const Icon = ICONS[theme]
  return (
    <Button
      variant="ghost"
      className="justify-start"
      onClick={() => onChange(nextTheme(theme))}
      aria-label={`Theme: ${LABELS[theme]}. Switch to ${LABELS[nextTheme(theme)]}`}
    >
      <Icon className="size-4" aria-hidden />
      Theme: {LABELS[theme]}
    </Button>
  )
}
