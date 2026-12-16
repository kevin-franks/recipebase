import type { DatabaseSync } from 'node:sqlite'

/** Runs `work` in a transaction: all of its writes are saved, or none are. */
export function inTransaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
