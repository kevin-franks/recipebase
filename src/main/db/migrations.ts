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
  },
  {
    version: 2,
    name: 'tags and full-text search',
    sql: `
      CREATE TABLE tags (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL UNIQUE
      );

      CREATE TABLE recipe_tags (
        recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
        tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
        PRIMARY KEY (recipe_id, tag_id)
      ) WITHOUT ROWID;

      CREATE INDEX recipe_tags_tag ON recipe_tags(tag_id, recipe_id);

      -- One search row per recipe (rowid = recipe id). The repository refreshes it on every save.
      CREATE VIRTUAL TABLE recipes_fts USING fts5(
        title, description, ingredients, tags,
        tokenize = 'unicode61 remove_diacritics 2',
        prefix = '2 3'
      );

      CREATE TRIGGER recipes_fts_delete AFTER DELETE ON recipes BEGIN
        DELETE FROM recipes_fts WHERE rowid = OLD.id;
      END;

      INSERT INTO recipes_fts (rowid, title, description, ingredients, tags)
      SELECT r.id, r.title, coalesce(r.description, ''),
             coalesce((SELECT group_concat(i.name, ' ') FROM ingredients i WHERE i.recipe_id = r.id), ''),
             ''
      FROM recipes r;
    `
  },
  {
    version: 3,
    name: 'recipe components',
    sql: `
      CREATE TABLE recipe_components (
        recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
        component_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE RESTRICT,
        position INTEGER NOT NULL,
        amount REAL NOT NULL DEFAULT 1 CHECK (amount > 0),
        PRIMARY KEY (recipe_id, component_id),
        CHECK (recipe_id <> component_id)
      ) WITHOUT ROWID;

      CREATE INDEX recipe_components_component ON recipe_components(component_id);
    `
  },
  {
    version: 4,
    name: 'shopping lists',
    sql: `
      CREATE TABLE shopping_lists (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );

      -- The recipes a list was made from. A deleted recipe keeps its title here.
      CREATE TABLE shopping_list_recipes (
        list_id INTEGER NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        recipe_id INTEGER REFERENCES recipes(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        scale REAL NOT NULL CHECK (scale > 0)
      );

      CREATE INDEX shopping_list_recipes_list ON shopping_list_recipes(list_id, position);
      CREATE INDEX shopping_list_recipes_recipe ON shopping_list_recipes(recipe_id);

      CREATE TABLE shopping_list_items (
        id INTEGER PRIMARY KEY,
        list_id INTEGER NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        name TEXT NOT NULL,
        quantity REAL,
        unit TEXT,
        aisle TEXT NOT NULL,
        checked INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1)),
        sources TEXT NOT NULL DEFAULT '[]'
      );

      CREATE INDEX shopping_list_items_list ON shopping_list_items(list_id, position);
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
