import { useEffect, useState } from 'react'
import type { AppInfo } from '@shared/ipc'
import type { UnitSystem } from '@shared/units'
import { useUnits } from '@renderer/hooks/useUnits'

const UNIT_OPTIONS: { value: UnitSystem; label: string; example: string }[] = [
  { value: 'us', label: 'US', example: 'cups, tablespoons, ounces and pounds' },
  { value: 'metric', label: 'Metric', example: 'millilitres, litres, grams and kilograms' }
]

/** Chooses how amounts are shown on recipe pages and shopping lists. */
function UnitsSetting() {
  const { units, setUnits } = useUnits()
  const [failed, setFailed] = useState(false)

  async function choose(next: UnitSystem) {
    setFailed(false)
    try {
      await setUnits(next)
    } catch {
      setFailed(true)
    }
  }

  return (
    <section className="max-w-lg rounded-lg border border-border bg-card p-6">
      <fieldset>
        <legend className="mb-1 text-lg font-semibold">Units</legend>
        <p className="mb-4 text-sm text-muted-foreground">
          Recipe pages and shopping lists show amounts in these units. Your recipes keep the units
          you typed.
        </p>
        <div className="flex flex-col gap-3">
          {UNIT_OPTIONS.map((option) => (
            <label key={option.value} className="flex items-start gap-3 text-sm">
              <input
                type="radio"
                name="units"
                value={option.value}
                className="mt-0.5 size-4 accent-primary"
                checked={units === option.value}
                onChange={() => void choose(option.value)}
              />
              <span>
                <span className="font-medium">{option.label}</span>
                <span className="block text-muted-foreground">{option.example}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {failed && (
        <p role="alert" className="mt-4 text-sm text-red-600">
          Your choice could not be saved. Please try again.
        </p>
      )}
    </section>
  )
}

export function SettingsPage() {
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    window.api
      .getAppInfo()
      .then((result) => active && setInfo(result))
      .catch(() => active && setError(true))
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="flex flex-col gap-6">
      <UnitsSetting />
      <section className="max-w-lg rounded-lg border border-border bg-card p-6">
        <h2 className="mb-4 text-lg font-semibold">About</h2>
        {error ? (
          <p role="alert" className="text-sm text-muted-foreground">
            App details could not be loaded.
          </p>
        ) : info ? (
          <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
            <dt className="text-muted-foreground">Version</dt>
            <dd data-testid="app-version">{info.version}</dd>
            <dt className="text-muted-foreground">Platform</dt>
            <dd>{info.platform}</dd>
            <dt className="text-muted-foreground">Storage</dt>
            <dd>On this computer only</dd>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">Loading…</p>
        )}
      </section>
    </div>
  )
}
