// The contract every project store adapter meets, as plain async checks with no test framework, so
// Vitest runs them on the memory adapter and the browser runs them on the IndexedDB adapter. Each
// check gets a fresh, empty adapter and returns null when it passes, or a sentence saying what
// went wrong.

import { PUT_CONFLICT, PUT_EXPECT } from './storeRevision.js'

const entry = (id, name, modifiedAt = '2026-11-22T10:00:00.000Z') => ({ id, name, modifiedAt })

// The entry as listed after `revision` writes of it.
const at = (stored, revision) => ({ ...stored, revision })

const sameJson = (left, right) => JSON.stringify(left) === JSON.stringify(right)

const byId = (left, right) => left.id.localeCompare(right.id)

const putThenGet = async (adapter) => {
  await adapter.put(entry('a', 'Alpha'), 'text a')
  const text = await adapter.getFile('a')
  const index = await adapter.listIndex()
  if (text !== 'text a') return `getFile after put returned ${JSON.stringify(text)}`
  if (!sameJson(index, [at(entry('a', 'Alpha'), 1)]))
    return `listIndex after put was ${JSON.stringify(index)}`
  return null
}

const keepsEntryFields = async (adapter) => {
  const typed = { ...entry('a', 'Alpha'), type: 'office' }
  await adapter.put(typed, 'text a')
  const index = await adapter.listIndex()
  return sameJson(index, [at(typed, 1)])
    ? null
    : `listIndex kept ${JSON.stringify(index)} of an entry with a type`
}

const putReplaces = async (adapter) => {
  await adapter.put(entry('a', 'Alpha'), 'old')
  await adapter.put(entry('a', 'Beta', '2026-11-23T10:00:00.000Z'), 'new')
  const text = await adapter.getFile('a')
  const index = await adapter.listIndex()
  if (text !== 'new') return `getFile after a second put returned ${JSON.stringify(text)}`
  if (!sameJson(index, [at(entry('a', 'Beta', '2026-11-23T10:00:00.000Z'), 2)])) {
    return `listIndex after a second put was ${JSON.stringify(index)}`
  }
  return null
}

const removeDrops = async (adapter) => {
  await adapter.put(entry('a', 'Alpha'), 'text a')
  await adapter.put(entry('b', 'Beta'), 'text b')
  await adapter.remove('a')
  const removed = await adapter.getFile('a')
  const index = await adapter.listIndex()
  if (removed !== undefined) return `getFile after remove returned ${JSON.stringify(removed)}`
  if (!sameJson(index, [at(entry('b', 'Beta'), 1)]))
    return `listIndex after remove was ${JSON.stringify(index)}`
  return null
}

const removeUnknown = async (adapter) => {
  await adapter.put(entry('a', 'Alpha'), 'text a')
  await adapter.remove('nope')
  const index = await adapter.listIndex()
  if (!sameJson(index, [at(entry('a', 'Alpha'), 1)])) {
    return `listIndex after removing an unknown id was ${JSON.stringify(index)}`
  }
  return null
}

const listsEvery = async (adapter) => {
  await adapter.put(entry('b', 'Beta'), 'text b')
  await adapter.put(entry('a', 'Alpha'), 'text a')
  const index = [...(await adapter.listIndex())].sort(byId)
  if (!sameJson(index, [at(entry('a', 'Alpha'), 1), at(entry('b', 'Beta'), 1)])) {
    return `listIndex with two projects was ${JSON.stringify(index)}`
  }
  return null
}

const missingFile = async (adapter) => {
  const text = await adapter.getFile('nope')
  return text === undefined ? null : `getFile for an unknown id returned ${JSON.stringify(text)}`
}

// Each row: what is stored first (`seed` puts), the put's expected revision, and what it must give.
const CONDITIONAL_PUTS = [
  {
    name: 'a new project when absent is expected',
    seed: 0,
    expectedRevision: PUT_EXPECT.absent,
    revision: 1,
  },
  {
    name: 'an existing project when absent is expected',
    seed: 1,
    expectedRevision: PUT_EXPECT.absent,
    conflict: PUT_CONFLICT.changed,
  },
  {
    name: 'a missing project when present is expected',
    seed: 0,
    expectedRevision: PUT_EXPECT.present,
    conflict: PUT_CONFLICT.missing,
  },
  {
    name: 'an existing project when present is expected',
    seed: 2,
    expectedRevision: PUT_EXPECT.present,
    revision: 3,
  },
  { name: 'the revision last seen', seed: 2, expectedRevision: 2, revision: 3 },
  {
    name: 'an older revision than stored',
    seed: 2,
    expectedRevision: 1,
    conflict: PUT_CONFLICT.changed,
  },
  {
    name: 'a revision of a missing project',
    seed: 0,
    expectedRevision: 1,
    conflict: PUT_CONFLICT.missing,
  },
  {
    name: 'no expectation over a stored project',
    seed: 1,
    expectedRevision: undefined,
    revision: 2,
  },
]

const conditionalPut =
  ({ seed, expectedRevision, revision, conflict }) =>
  async (adapter) => {
    for (let count = 0; count < seed; count += 1) await adapter.put(entry('a', 'Alpha'), 'before')
    const outcome = await adapter.put(entry('a', 'Beta'), 'after', { expectedRevision })
    const record = await adapter.getRecord('a')
    const index = await adapter.listIndex()
    if (conflict !== undefined) {
      if (outcome?.conflict !== conflict)
        return `put gave ${JSON.stringify(outcome)}, not ${conflict}`
      const kept = seed === 0 ? undefined : { text: 'before', revision: seed }
      if (!sameJson(record, kept)) return `a refused put left ${JSON.stringify(record)}`
      return null
    }
    if (outcome?.revision !== revision)
      return `put gave ${JSON.stringify(outcome)}, not ${revision}`
    if (!sameJson(record, { text: 'after', revision }))
      return `getRecord gave ${JSON.stringify(record)}`
    if (!sameJson(index, [at(entry('a', 'Beta'), revision)])) {
      return `listIndex after the put was ${JSON.stringify(index)}`
    }
    return null
  }

// A new id starts at revision 1.
const firstPutIsRevisionOne = async (adapter) => {
  const outcome = await adapter.put(entry('a', 'Alpha'), 'text a')
  return outcome?.revision === 1 ? null : `a first put gave ${JSON.stringify(outcome)}`
}

// A project stored again under a removed id carries on from the removed one's revision, so a
// writer that saw the removed project cannot save over the new one.
const putAfterRemoveContinues = async (adapter) => {
  await adapter.put(entry('a', 'Alpha'), 'first')
  await adapter.put(entry('a', 'Alpha'), 'second')
  await adapter.remove('a')
  const removed = await adapter.getRecord('a')
  if (removed !== undefined) return `getRecord after remove returned ${JSON.stringify(removed)}`
  const again = await adapter.put(entry('a', 'Beta'), 'again', {
    expectedRevision: PUT_EXPECT.absent,
  })
  if (again?.revision !== 3) return `a put after remove gave ${JSON.stringify(again)}, not 3`
  const stale = await adapter.put(entry('a', 'Gamma'), 'stale', { expectedRevision: 2 })
  if (stale?.conflict !== PUT_CONFLICT.changed)
    return `a stale put after remove gave ${JSON.stringify(stale)}`
  const index = await adapter.listIndex()
  if (!sameJson(index, [at(entry('a', 'Beta'), 3)])) {
    return `listIndex after a put over a removed id was ${JSON.stringify(index)}`
  }
  return null
}

// Removing a project twice, or putting an expected revision of a removed one, finds it missing.
const removedIsMissing = async (adapter) => {
  await adapter.put(entry('a', 'Alpha'), 'text a')
  await adapter.remove('a')
  await adapter.remove('a')
  const outcome = await adapter.put(entry('a', 'Alpha'), 'back', { expectedRevision: 1 })
  if (outcome?.conflict !== PUT_CONFLICT.missing)
    return `a put over a removed id gave ${JSON.stringify(outcome)}`
  const index = await adapter.listIndex()
  return sameJson(index, []) ? null : `listIndex after two removes was ${JSON.stringify(index)}`
}

// Two writers that saw the same revision put at once: exactly one is stored and the other is
// refused, as the check and the write of each put are one step.
const racingPutsOneWins = async (adapter) => {
  await adapter.put(entry('a', 'Alpha'), 'seen')
  const outcomes = await Promise.all([
    adapter.put(entry('a', 'Alpha'), 'first', { expectedRevision: 1 }),
    adapter.put(entry('a', 'Alpha'), 'second', { expectedRevision: 1 }),
  ])
  const winners = outcomes.filter((outcome) => outcome?.revision === 2)
  const losers = outcomes.filter((outcome) => outcome?.conflict === PUT_CONFLICT.changed)
  if (winners.length !== 1 || losers.length !== 1) {
    return `two racing puts gave ${JSON.stringify(outcomes)}`
  }
  const record = await adapter.getRecord('a')
  const winner = outcomes[0].revision === 2 ? 'first' : 'second'
  return sameJson(record, { text: winner, revision: 2 })
    ? null
    : `after two racing puts getRecord gave ${JSON.stringify(record)}`
}

const missingRecord = async (adapter) => {
  const record = await adapter.getRecord('nope')
  return record === undefined
    ? null
    : `getRecord for an unknown id returned ${JSON.stringify(record)}`
}

/** The contract's checks by name. Run each on its own fresh adapter. */
export const STORE_CONTRACT = Object.freeze({
  ...Object.fromEntries(
    CONDITIONAL_PUTS.map((row) => [`conditional put of ${row.name}`, conditionalPut(row)]),
  ),
  'a first put is revision 1': firstPutIsRevisionOne,
  'getRecord of an unknown id is undefined': missingRecord,
  'put then get': putThenGet,
  'put keeps every field of the entry': keepsEntryFields,
  'put replaces': putReplaces,
  'remove drops': removeDrops,
  'remove of an unknown id changes nothing': removeUnknown,
  'a put after remove carries on from the removed revision': putAfterRemoveContinues,
  'a removed project is missing': removedIsMissing,
  'of two racing puts of one revision, one is stored': racingPutsOneWins,
  'list holds every project': listsEvery,
  'get of an unknown id is undefined': missingFile,
})

/**
 * Runs every check, each on an adapter from `makeAdapter()`, and returns the failures as
 * `{ check, failure }`; an empty list means the adapter meets the contract.
 */
export const runStoreContract = (makeAdapter) =>
  // One check at a time: the IndexedDB adapters share one browser database.
  Object.entries(STORE_CONTRACT).reduce(async (earlier, [check, run]) => {
    const outcomes = await earlier
    const failure = await run(await makeAdapter())
    return failure === null ? outcomes : [...outcomes, { check, failure }]
  }, Promise.resolve([]))
