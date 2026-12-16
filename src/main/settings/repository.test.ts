import { openDatabase } from '../db/connection'
import { migrate } from '../db/migrations'
import { createSettingsRepository } from './repository'

function setup() {
  const db = openDatabase(':memory:')
  migrate(db)
  return { db, settings: createSettingsRepository(db) }
}

describe('settings repository', () => {
  it('uses US units until told otherwise', () => {
    expect(setup().settings.get()).toEqual({ units: 'us' })
  })

  it('saves the unit system', () => {
    const { settings } = setup()
    expect(settings.update({ units: 'metric' })).toEqual({ units: 'metric' })
    expect(settings.get()).toEqual({ units: 'metric' })
    expect(settings.update({})).toEqual({ units: 'metric' })
    expect(settings.update({ units: 'us' })).toEqual({ units: 'us' })
  })

  it('refuses unknown values, and ignores bad saved ones', () => {
    const { db, settings } = setup()
    expect(() => settings.update({ units: 'imperial' as never })).toThrow()
    db.prepare("INSERT INTO settings (key, value) VALUES ('units', 'imperial')").run()
    expect(settings.get()).toEqual({ units: 'us' })
  })
})
