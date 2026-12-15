import { useEffect, useState } from 'react'
import type { AppInfo } from '@shared/ipc'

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
  )
}
