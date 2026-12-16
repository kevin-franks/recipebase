import type { DatabaseSync } from 'node:sqlite'
import { DEFAULT_SETTINGS, SettingsUpdateSchema, type AppSettings } from '@shared/settings'
import { UnitSystemSchema } from '@shared/units'

export interface SettingsRepository {
  get(): AppSettings
  update(changes: Partial<AppSettings>): AppSettings
}

/** App preferences, stored in the database so the main process can use them too. */
export function createSettingsRepository(db: DatabaseSync): SettingsRepository {
  const read = db.prepare('SELECT value FROM settings WHERE key = ?')
  const write = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  )

  function get(): AppSettings {
    const row = read.get('units') as { value: string } | undefined
    // A value this version doesn't know falls back to the default instead of failing.
    const units = UnitSystemSchema.safeParse(row?.value)
    return { units: units.success ? units.data : DEFAULT_SETTINGS.units }
  }

  return {
    get,
    update(changes) {
      const valid = SettingsUpdateSchema.parse(changes)
      if (valid.units) write.run('units', valid.units)
      return get()
    }
  }
}
