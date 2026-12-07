import { STORE_LAYOUT } from '../flow/storeLayout.js'
import {
  STORE_CLOSED_ERROR,
  STORE_OUTDATED_ERROR,
  checkPut,
  isStored,
  revisionOf,
  tombstoneOf,
} from '../flow/storeRevision.js'

const { database, version, indexStore, filesStore } = STORE_LAYOUT

// A request's result as a promise.
const requestResult = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

// Why a connection closed, set by openProjectsDatabase: this tab closed it for a newer version
// of the app, or the browser closed it. Keyed by connection, so a closed one is never kept alive.
const CLOSED_BY = Object.freeze({ newerVersion: 'newerVersion', browser: 'browser' })
const closeReasons = new WeakMap()

const CLOSED_ERRORS = {
  [CLOSED_BY.newerVersion]: () =>
    Object.assign(new Error('a newer version of the app holds the projects database'), {
      name: STORE_OUTDATED_ERROR,
    }),
  [CLOSED_BY.browser]: () =>
    Object.assign(new Error('the browser closed the projects database'), {
      name: STORE_CLOSED_ERROR,
    }),
}

// A transaction over both stores, or the error for a connection that is closed: out of date when
// this tab closed it for a newer version, closed when the browser did.
const openTransaction = (db, mode) => {
  try {
    return { transaction: db.transaction([indexStore, filesStore], mode) }
  } catch (error) {
    const reason = closeReasons.get(db)
    return {
      error: error?.name === 'InvalidStateError' && reason ? CLOSED_ERRORS[reason]() : error,
    }
  }
}

// Runs `work` in one transaction over both stores, settling only when the transaction does: a
// write resolves on `complete`, so a write the browser aborts halfway rejects and leaves nothing.
const inTransaction = (db, mode, work) =>
  new Promise((resolve, reject) => {
    const { transaction, error } = openTransaction(db, mode)
    if (error) {
      reject(error)
      return
    }
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error ?? new Error('transaction aborted'))
    const index = transaction.objectStore(indexStore)
    const files = transaction.objectStore(filesStore)
    const worked = work({ index, files })
    // Resolves with what `work` gave once the transaction commits; a failed `work` rejects below.
    transaction.oncomplete = () => worked.then(resolve, () => {})
    worked.catch((error) => {
      try {
        transaction.abort()
      } catch {
        // Already finished or aborted: there is nothing left to undo.
      }
      reject(error)
    })
  })

/**
 * Opens the projects database, creating its stores on first use. Rejects when the browser will
 * not open it: `open` throws, or fires `error` or `blocked`. When a newer version of the app opens
 * the database in another tab, the connection closes so that tab need not wait, and
 * `onVersionChange` is called; every later call of an adapter over it rejects with
 * STORE_OUTDATED_ERROR. When the browser closes the connection itself, or the database is
 * deleted, every later call rejects with STORE_CLOSED_ERROR.
 * @param {IDBFactory} factory
 * @param {{ onVersionChange?: () => void }} [options]
 * @returns {Promise<IDBDatabase>}
 */
export const openProjectsDatabase = (factory, { onVersionChange = () => {} } = {}) =>
  new Promise((resolve, reject) => {
    const request = factory.open(database, version)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(indexStore))
        db.createObjectStore(indexStore, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(filesStore)) db.createObjectStore(filesStore)
    }
    const outcome = { rejected: false }
    const fail = (error) => {
      outcome.rejected = true
      reject(error)
    }
    request.onsuccess = () => {
      const db = request.result
      // A connection that opens after a `blocked` refusal is not used, so it is closed.
      if (outcome.rejected) {
        db.close()
        return
      }
      // A newer version opened in another tab must not wait on this one. A deletion of the
      // database is a versionchange to no version: closed, but not by a newer app.
      db.onversionchange = (event) => {
        const isNewerVersion = event.newVersion !== null
        closeReasons.set(db, isNewerVersion ? CLOSED_BY.newerVersion : CLOSED_BY.browser)
        db.close()
        if (isNewerVersion) onVersionChange()
      }
      // The browser closed the connection itself, as when the site's data is cleared.
      db.onclose = () => {
        closeReasons.set(db, CLOSED_BY.browser)
      }
      resolve(db)
    }
    request.onerror = () => fail(request.error)
    request.onblocked = () => fail(new Error('blocked'))
  })

/**
 * The project store adapter over a database from openProjectsDatabase (see memoryStoreAdapter.js
 * for the interface). Request-to-promise plumbing only: ordering and error mapping live in the
 * store. Once the connection is closed, every call rejects with STORE_OUTDATED_ERROR, or with
 * STORE_CLOSED_ERROR when the browser closed it.
 * @param {IDBDatabase} db
 */
export const createIndexedDbAdapter = (db) => {
  const run = (mode, work) => inTransaction(db, mode, work)
  return {
    listIndex: () =>
      run('readonly', async ({ index }) => (await requestResult(index.getAll())).filter(isStored)),
    getFile: (id) => run('readonly', ({ files }) => requestResult(files.get(id))),
    getRecord: (id) =>
      run('readonly', async ({ index, files }) => {
        const [entry, text] = await Promise.all([
          requestResult(index.get(id)),
          requestResult(files.get(id)),
        ])
        return isStored(entry) ? { text, revision: revisionOf(entry) } : undefined
      }),
    // The check reads the entry inside the write's own transaction, waiting only on its request,
    // so no other tab's write can land between the check and the write.
    put: (entry, text, { expectedRevision } = {}) =>
      run('readwrite', async ({ index, files }) => {
        const outcome = checkPut(await requestResult(index.get(entry.id)), expectedRevision)
        if (outcome.conflict) return outcome
        index.put({ ...entry, revision: outcome.revision })
        files.put(text, entry.id)
        return outcome
      }),
    remove: (id) =>
      run('readwrite', async ({ index, files }) => {
        const stored = await requestResult(index.get(id))
        if (isStored(stored)) index.put(tombstoneOf(stored))
        files.delete(id)
      }),
  }
}
