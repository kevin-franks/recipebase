import { DatabaseSync } from 'node:sqlite'
import { migrate, MIGRATIONS, schemaVersion, type Migration } from './migrations'

const tables = (db: DatabaseSync) =>
  (
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as {
      name: string
    }[]
  ).map((r) => r.name)

describe('migrate', () => {
  it('creates the schema on a new database', () => {
    const db = new DatabaseSync(':memory:')
    expect(migrate(db)).toBe(MIGRATIONS.at(-1)!.version)
    expect(tables(db)).toEqual(expect.arrayContaining(['recipes', 'ingredients', 'settings']))
  })

  it('does nothing when the schema is current', () => {
    const db = new DatabaseSync(':memory:')
    migrate(db)
    const beforeMigrate = vi.fn()
    expect(migrate(db, { beforeMigrate })).toBe(schemaVersion(db))
    expect(beforeMigrate).not.toHaveBeenCalled()
  })

  it('runs only pending migrations, in order, and backs up first', () => {
    const db = new DatabaseSync(':memory:')
    const steps: Migration[] = [
      { version: 2, name: 'b', sql: 'CREATE TABLE b (id INTEGER)' },
      { version: 1, name: 'a', sql: 'CREATE TABLE a (id INTEGER)' }
    ]
    const beforeMigrate = vi.fn()
    migrate(db, { migrations: steps.slice(1), beforeMigrate })
    expect(beforeMigrate).not.toHaveBeenCalled()
    expect(migrate(db, { migrations: steps, beforeMigrate })).toBe(2)
    expect(beforeMigrate).toHaveBeenCalledWith(1)
    expect(tables(db)).toEqual(['a', 'b'])
  })

  it('rolls back a failed migration and leaves the version unchanged', () => {
    const db = new DatabaseSync(':memory:')
    const steps: Migration[] = [
      { version: 1, name: 'good', sql: 'CREATE TABLE a (id INTEGER)' },
      { version: 2, name: 'bad', sql: 'CREATE TABLE c (id INTEGER); THIS IS NOT SQL' }
    ]
    expect(() => migrate(db, { migrations: steps })).toThrow('Migration 2 (bad) failed')
    expect(schemaVersion(db)).toBe(1)
    expect(tables(db)).toEqual(['a'])
  })
})
