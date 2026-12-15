import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { tempDir } from '../test-utils'
import { backupDatabase, backupPath, openAppDatabase, openDatabase } from './connection'
import { MIGRATIONS, schemaVersion, type Migration } from './migrations'

let dir: string
let cleanup: () => void
beforeEach(() => ({ dir, cleanup } = tempDir()))
afterEach(() => cleanup())

describe('openDatabase', () => {
  it('turns on foreign keys and WAL for files', () => {
    const db = openDatabase(join(dir, 'a.db'))
    expect(db.prepare('PRAGMA foreign_keys').get()).toEqual({ foreign_keys: 1 })
    expect(db.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' })
    db.close()
  })

  it('opens an in-memory database', () => {
    const db = openDatabase(':memory:')
    expect(db.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'memory' })
  })
})

describe('backups', () => {
  it('names backups by version and time', () => {
    expect(backupPath('/data/recipebase.db', 3, new Date('2026-12-15T03:04:05.678Z'))).toBe(
      '/data/recipebase.db.v3-2026-12-15T03-04-05-678Z.bak'
    )
  })

  it('writes a readable copy and refuses to overwrite one', () => {
    const db = openDatabase(':memory:')
    db.exec("CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('kept')")
    const target = join(dir, 'copy.bak')
    backupDatabase(db, target)
    expect(new DatabaseSync(target).prepare('SELECT v FROM t').get()).toEqual({ v: 'kept' })
    expect(() => backupDatabase(db, target)).toThrow('already exists')
  })
})

describe('openAppDatabase', () => {
  const now = new Date('2026-01-01T00:00:00.000Z')
  const v1: Migration[] = [{ version: 1, name: 'one', sql: 'CREATE TABLE notes (v TEXT)' }]
  const v2: Migration[] = [
    ...v1,
    { version: 2, name: 'two', sql: 'ALTER TABLE notes ADD COLUMN w TEXT' }
  ]

  it('creates and migrates a new database without a backup', () => {
    const path = join(dir, 'recipebase.db')
    const db = openAppDatabase(path)
    expect(schemaVersion(db)).toBe(MIGRATIONS.at(-1)!.version)
    db.close()
    expect(readdirSync(dir).filter((f) => f.endsWith('.bak'))).toEqual([])
  })

  it('backs up the existing data before upgrading the schema', () => {
    const path = join(dir, 'recipebase.db')
    const first = openAppDatabase(path, { now: () => now, migrations: v1 })
    first.exec("INSERT INTO notes VALUES ('before upgrade')")
    first.close()

    const upgraded = openAppDatabase(path, { migrations: v2 })
    expect(schemaVersion(upgraded)).toBe(2)
    upgraded.close()

    const backups = readdirSync(dir).filter((f) => f.endsWith('.bak'))
    expect(backups).toEqual([expect.stringMatching(/^recipebase\.db\.v1-\d{4}-.*\.bak$/)])
    const backup = new DatabaseSync(join(dir, backups[0]!))
    expect(backup.prepare('SELECT * FROM notes').all()).toEqual([{ v: 'before upgrade' }])
    expect(backup.prepare('PRAGMA user_version').get()).toEqual({ user_version: 1 })
  })
})
