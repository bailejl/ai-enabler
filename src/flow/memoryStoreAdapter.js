import { checkPut, revisionOf } from './storeRevision.js'

/**
 * A project store adapter that keeps everything in memory: the test double for the store and the
 * fallback when the browser will not open its own storage. Every call is async, like the
 * IndexedDB adapter, and copies on the way in and out, so no caller shares an object with it.
 *
 * - `listIndex()`: every index entry `{ id, name, modifiedAt, type?, revision? }`, in no particular
 *   order. An entry comes back with every field it was put with, plus the revision put gave it.
 * - `getFile(id)`: the stored text, or undefined when the id is not stored.
 * - `getRecord(id)`: `{ text, revision }` read together (see storeRevision.js), or undefined when
 *   the id is not stored.
 * - `put(entry, text, { expect }?)`: checks `expect` against what is stored and, when it holds,
 *   stores the entry and its text together, replacing any with the same id, with the next
 *   revision. Resolves to `{ revision }`, or `{ conflict }` and stores nothing (see `checkPut`).
 *   The check and the write are one step: no other call runs between them.
 * - `remove(id)`: drops the entry and its text; an unknown id changes nothing.
 */
export const createMemoryStoreAdapter = () => {
  const entries = new Map()
  const files = new Map()
  return {
    listIndex: async () => [...entries.values()].map((entry) => ({ ...entry })),
    getFile: async (id) => files.get(id),
    getRecord: async (id) =>
      entries.has(id) ? { text: files.get(id), revision: revisionOf(entries.get(id)) } : undefined,
    put: async (entry, text, { expect } = {}) => {
      const outcome = checkPut(entries.get(entry.id), expect)
      if (outcome.conflict) return outcome
      entries.set(entry.id, { ...entry, revision: outcome.revision })
      files.set(entry.id, text)
      return outcome
    },
    remove: async (id) => {
      entries.delete(id)
      files.delete(id)
    },
  }
}
