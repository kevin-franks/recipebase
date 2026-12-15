import type { DatabaseSync } from 'node:sqlite'

export interface Migration {
  version: number
  name: string
  sql: string
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'recipes and ingredients',
    sql: `
      CREATE TABLE recipes (
        id INTEGER PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT,
        servings INTEGER,
        prep_minutes INTEGER,
        cook_minutes INTEGER,
        instructions TEXT,
        source TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      CREATE TABLE ingredients (
        id INTEGER PRIMARY KEY,
        recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        quantity REAL,
        unit TEXT,
        name TEXT NOT NULL,
        note TEXT
      );

      CREATE INDEX ingredients_recipe ON ingredients(recipe_id, position);

      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `
  }
]

export function schemaVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number }
  return row.user_version
}

export interface MigrateOptions {
  migrations?: readonly Migration[]
  /** Called once before any migration runs on a database that already has data. */
  beforeMigrate?: (fromVersion: number) => void
}

/** Brings the schema up to date. Each migration runs in its own transaction. */
export function migrate(db: DatabaseSync, options: MigrateOptions = {}): number {
  const migrations = options.migrations ?? MIGRATIONS
  const current = schemaVersion(db)
  const pending = migrations
    .filter((m) => m.version > current)
    .sort((a, b) => a.version - b.version)
  if (pending.length === 0) return current

  if (current > 0) options.beforeMigrate?.(current)

  for (const migration of pending) {
    db.exec('BEGIN')
    try {
      db.exec(migration.sql)
      db.exec(`PRAGMA user_version = ${migration.version}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw new Error(`Migration ${migration.version} (${migration.name}) failed`, { cause: error })
    }
  }
  return schemaVersion(db)
}
