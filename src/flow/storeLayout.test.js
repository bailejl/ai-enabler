import { describe, expect, it } from 'vitest'
import { CURRENT_SCHEMA_VERSION } from './schema/version.js'
import { DATABASE_VERSION_FOR_SCHEMA, STORE_LAYOUT } from './storeLayout.js'

describe('store layout', () => {
  it('has a database version for the current save-file schema version', () => {
    expect(DATABASE_VERSION_FOR_SCHEMA[CURRENT_SCHEMA_VERSION]).toBeGreaterThanOrEqual(2)
    expect(STORE_LAYOUT.version).toBe(DATABASE_VERSION_FOR_SCHEMA[CURRENT_SCHEMA_VERSION])
  })

  it('never lowers the database version for a later schema version', () => {
    const versions = Object.values(DATABASE_VERSION_FOR_SCHEMA)
    expect(versions).toEqual([...versions].sort((left, right) => left - right))
  })
})
