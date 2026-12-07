import { describe, expect, it } from 'vitest'
import { CURRENT_SCHEMA_VERSION } from './schema/version.js'
import { DATABASE_VERSION_FOR_SCHEMA, STORE_LAYOUT } from './storeLayout.js'

// Database version 1 held every save-file schema up to 0.1.0, before this map existed.
const FIRST_DATABASE_VERSION = 1

const bySchemaVersion = ([left], [right]) => {
  const parts = (version) => version.split('.').map(Number)
  const [l, r] = [parts(left), parts(right)]
  return l[0] - r[0] || l[1] - r[1] || l[2] - r[2]
}

describe('store layout', () => {
  it('opens the database version mapped to the current save-file schema version', () => {
    expect(Object.hasOwn(DATABASE_VERSION_FOR_SCHEMA, CURRENT_SCHEMA_VERSION)).toBe(true)
    expect(STORE_LAYOUT.version).toBe(DATABASE_VERSION_FOR_SCHEMA[CURRENT_SCHEMA_VERSION])
  })

  it('gives each schema version its own, higher database version', () => {
    const versions = Object.entries(DATABASE_VERSION_FOR_SCHEMA)
      .toSorted(bySchemaVersion)
      .map(([, database]) => database)
    const previous = [FIRST_DATABASE_VERSION, ...versions.slice(0, -1)]
    versions.forEach((database, index) => {
      expect(Number.isInteger(database)).toBe(true)
      expect(database).toBeGreaterThan(previous[index])
    })
  })
})
