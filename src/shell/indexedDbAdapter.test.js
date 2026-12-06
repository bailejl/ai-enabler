import { describe, expect, it } from 'vitest'
import { STORE_CLOSED_ERROR, STORE_OUTDATED_ERROR } from '../flow/storeRevision.js'
import { createIndexedDbAdapter, openProjectsDatabase } from './indexedDbAdapter.js'

// Opens a fake connection through openProjectsDatabase. Once the connection is closed, by this tab
// or by the browser, `transaction` throws InvalidStateError, as IndexedDB does.
const openFakeDatabase = async () => {
  const state = { closed: false, versionChanges: 0 }
  const fake = {
    objectStoreNames: { contains: () => true },
    close: () => {
      state.closed = true
    },
    transaction: () => {
      if (state.closed) throw Object.assign(new Error('closed'), { name: 'InvalidStateError' })
      throw new Error('a test that needs a transaction uses a real database')
    },
  }
  const factory = {
    open: () => {
      const request = { result: fake }
      setTimeout(() => request.onsuccess())
      return request
    },
  }
  const db = await openProjectsDatabase(factory, {
    onVersionChange: () => {
      state.versionChanges += 1
    },
  })
  // The browser closing the connection itself (site data cleared): no close() call, then `close`.
  const closeByBrowser = () => {
    state.closed = true
    db.onclose()
  }
  return { db, state, closeByBrowser }
}

describe('an IndexedDB adapter over a closed connection', () => {
  it('rejects with the outdated error once a newer version of the app takes over', async () => {
    const { db, state } = await openFakeDatabase()
    db.onversionchange()
    expect(state.versionChanges).toBe(1)
    await expect(createIndexedDbAdapter(db).listIndex()).rejects.toMatchObject({
      name: STORE_OUTDATED_ERROR,
    })
  })

  it('rejects with the closed error, not the outdated one, when the browser closes it', async () => {
    const { db, state, closeByBrowser } = await openFakeDatabase()
    closeByBrowser()
    expect(state.versionChanges).toBe(0)
    await expect(createIndexedDbAdapter(db).listIndex()).rejects.toMatchObject({
      name: STORE_CLOSED_ERROR,
    })
  })
})
