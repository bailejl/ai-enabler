import { describe, expect, it } from 'vitest'
import { STORE_CLOSED_ERROR, STORE_OUTDATED_ERROR } from '../flow/storeRevision.js'
import { createIndexedDbAdapter, openProjectsDatabase } from './indexedDbAdapter.js'

// Opens a fake connection through openProjectsDatabase. Once the connection is closed, by this tab
// or by the browser, `transaction` throws InvalidStateError, as IndexedDB does.
// `failure`, when given, is what `transaction` throws while the connection is open.
const openFakeDatabase = async (failure = null) => {
  const state = { closed: false, versionChanges: 0 }
  const fake = {
    objectStoreNames: { contains: () => true },
    close: () => {
      state.closed = true
    },
    transaction: () => {
      if (state.closed) throw Object.assign(new Error('closed'), { name: 'InvalidStateError' })
      if (failure !== null) throw failure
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

// Every adapter operation that opens a transaction.
const OPERATIONS = [
  ['listIndex', (adapter) => adapter.listIndex()],
  ['getRecord', (adapter) => adapter.getRecord('p1')],
  ['put', (adapter) => adapter.put({ id: 'p1', name: 'Checkout' }, '{}')],
  ['remove', (adapter) => adapter.remove('p1')],
]

describe('an IndexedDB adapter over a closed connection', () => {
  it.each(OPERATIONS)(
    '%s rejects with the outdated error once a newer version of the app takes over',
    async (_, run) => {
      const { db, state } = await openFakeDatabase()
      db.onversionchange({ newVersion: 3 })
      expect(state.versionChanges).toBe(1)
      await expect(run(createIndexedDbAdapter(db))).rejects.toMatchObject({
        name: STORE_OUTDATED_ERROR,
      })
    },
  )

  it.each(OPERATIONS)(
    '%s rejects with the closed error, not the outdated one, when the browser closes it',
    async (_, run) => {
      const { db, state, closeByBrowser } = await openFakeDatabase()
      closeByBrowser()
      expect(state.versionChanges).toBe(0)
      await expect(run(createIndexedDbAdapter(db))).rejects.toMatchObject({
        name: STORE_CLOSED_ERROR,
      })
    },
  )

  it('rejects with the closed error, not the outdated one, when the database is deleted', async () => {
    const { db, state } = await openFakeDatabase()
    // A deletion is a versionchange to no version.
    db.onversionchange({ newVersion: null })
    expect(state.versionChanges).toBe(0)
    await expect(createIndexedDbAdapter(db).listIndex()).rejects.toMatchObject({
      name: STORE_CLOSED_ERROR,
    })
  })

  it('passes an InvalidStateError through when nothing recorded why the connection closed', async () => {
    const { db } = await openFakeDatabase()
    db.close()
    await expect(createIndexedDbAdapter(db).listIndex()).rejects.toMatchObject({
      name: 'InvalidStateError',
    })
  })
})

describe('an IndexedDB adapter over an open connection', () => {
  it('passes a failure other than InvalidStateError through unchanged', async () => {
    const quota = Object.assign(new Error('full'), { name: 'QuotaExceededError' })
    const { db } = await openFakeDatabase(quota)
    await expect(createIndexedDbAdapter(db).listIndex()).rejects.toBe(quota)
  })
})
