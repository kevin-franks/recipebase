import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { migrate, MIGRATIONS, type Migration } from './migrations'

export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys = ON')
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
  return db
}

/** Writes a consistent copy of the database to `target`. */
export function backupDatabase(db: DatabaseSync, target: string): void {
  if (existsSync(target)) throw new Error(`Backup file already exists: ${target}`)
  db.prepare('VACUUM INTO ?').run(target)
}

export function backupPath(dbPath: string, fromVersion: number, now = new Date()): string {
  const stamp = now.toISOString().replace(/[:.]/g, '-')
  return `${dbPath}.v${fromVersion}-${stamp}.bak`
}

/** Opens the app database and migrates it, backing it up first if it already holds data. */
export function openAppDatabase(
  path: string,
  { now = () => new Date(), migrations = MIGRATIONS as readonly Migration[] } = {}
): DatabaseSync {
  const db = openDatabase(path)
  migrate(db, {
    migrations,
    beforeMigrate: (from) => backupDatabase(db, backupPath(path, from, now()))
  })
  return db
}
