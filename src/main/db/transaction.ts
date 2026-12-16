import type { DatabaseSync } from 'node:sqlite'

const depths = new WeakMap<DatabaseSync, number>()

/**
 * Runs `work` in a transaction: all of its writes are saved, or none are. Calls can nest (an
 * import that creates several recipes, each in its own transaction); each level is a savepoint.
 */
export function inTransaction<T>(db: DatabaseSync, work: () => T): T {
  const depth = depths.get(db) ?? 0
  const name = `level_${depth}`
  db.exec(`SAVEPOINT ${name}`)
  depths.set(db, depth + 1)
  try {
    const result = work()
    db.exec(`RELEASE ${name}`)
    return result
  } catch (error) {
    db.exec(`ROLLBACK TO ${name}`)
    db.exec(`RELEASE ${name}`)
    throw error
  } finally {
    depths.set(db, depth)
  }
}
