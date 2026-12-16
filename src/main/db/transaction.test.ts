import { openDatabase } from './connection'
import { inTransaction } from './transaction'

function setup() {
  const db = openDatabase(':memory:')
  db.exec('CREATE TABLE t (v TEXT)')
  const values = () => (db.prepare('SELECT v FROM t').all() as { v: string }[]).map((r) => r.v)
  const add = (v: string) => db.prepare('INSERT INTO t VALUES (?)').run(v)
  return { db, values, add }
}

describe('inTransaction', () => {
  it('saves all the work, or none of it', () => {
    const { db, values, add } = setup()
    expect(inTransaction(db, () => (add('a'), 1))).toBe(1)
    expect(() =>
      inTransaction(db, () => {
        add('b')
        throw new Error('stop')
      })
    ).toThrow('stop')
    expect(values()).toEqual(['a'])
    expect(db.isTransaction).toBe(false)
  })

  it('nests, rolling back only the inner work when it fails', () => {
    const { db, values, add } = setup()
    inTransaction(db, () => {
      add('outer')
      expect(() =>
        inTransaction(db, () => {
          add('inner')
          throw new Error('stop')
        })
      ).toThrow()
      inTransaction(db, () => add('second'))
    })
    expect(values()).toEqual(['outer', 'second'])
    expect(db.isTransaction).toBe(false)
  })
})
