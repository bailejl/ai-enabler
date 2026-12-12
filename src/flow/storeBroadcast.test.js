import { describe, expect, it, vi } from 'vitest'
import { createMemoryStoreAdapter } from './memoryStoreAdapter.js'
import { createProjectLibrary } from './projectLibrary.js'
import { createProjectStore } from './projectStore.js'
import { CURRENT_SCHEMA_VERSION } from './schema/version.js'
import { makeMemoryProject } from './testHelpers.js'
import {
  broadcastWrites,
  parseWriteMessage,
  toElsewhereEvent,
  trackOpens,
} from './storeBroadcast.js'
import { FRESHNESS, STORE_CODES } from './storeRevision.js'
import { STORE_STATUS_EVENT } from './storeStatus.js'

describe('toElsewhereEvent', () => {
  it.each([
    [FRESHNESS.changed, STORE_CODES.changedElsewhere],
    [FRESHNESS.deleted, STORE_CODES.deletedElsewhere],
  ])('marks a project that is %s since this tab read it', (freshness, code) => {
    expect(toElsewhereEvent('p1', freshness)).toEqual({
      type: STORE_STATUS_EVENT.writtenElsewhere,
      id: 'p1',
      code,
    })
  })

  it.each([FRESHNESS.current, FRESHNESS.unknown])('gives nothing for a %s project', (freshness) => {
    expect(toElsewhereEvent('p1', freshness)).toBeNull()
  })
})

describe('parseWriteMessage', () => {
  it('keeps the id and whether it was deleted', () => {
    expect(parseWriteMessage({ id: 'p1', deleted: false, extra: 1 })).toEqual({
      id: 'p1',
      deleted: false,
    })
  })

  it.each([null, 'p1', { id: 1, deleted: false }, { id: 'p1' }, { id: 'p1', deleted: 'yes' }])(
    'refuses %j',
    (message) => {
      expect(parseWriteMessage(message)).toBeNull()
    },
  )
})

const project = (id, name = 'Checkout') => makeMemoryProject({ project: { id, name } })

// A library over `adapter`, as one tab sees it, with p1 to p4 stored and read by this tab.
const tabWithProjects = async (adapter = createMemoryStoreAdapter()) => {
  const ids = { next: 0 }
  const library = createProjectLibrary(createProjectStore(adapter), {
    newId: () => {
      ids.next += 1
      return `n${ids.next}`
    },
  })
  for (const id of ['p1', 'p2', 'p3', 'p4']) await library.save(project(id))
  return library
}

// An adapter that stores nothing: every write is refused as STORE_WRITE_FAILED.
// double-waiver: B1 - the adapter fronts the IndexedDB connection; fault injected at the port
const refusingAdapter = (adapter) => ({
  ...adapter,
  put: () => Promise.reject(new Error('quota')),
  remove: () => Promise.reject(new Error('quota')),
})

describe('broadcastWrites', () => {
  const file = (id) => ({ schemaVersion: CURRENT_SCHEMA_VERSION, ...project(id, 'Imported') })
  // Each write, how it is called, and the id a write that works announces for its result.
  const WRITES = [
    ['save', (library) => library.save(project('p1', 'Edited')), () => 'p1'],
    ['rename', (library) => library.rename('p2', 'Payments'), () => 'p2'],
    ['remove', (library) => library.remove('p3'), () => 'p3'],
    ['create', (library) => library.create('Payments', 'office'), (r) => r.project.project.id],
    ['duplicate', (library) => library.duplicate('p4'), (r) => r.project.project.id],
    ['importNew', (library) => library.importNew(file('fresh')), (r) => r.project.project.id],
  ]

  it.each(WRITES)('tells other tabs about a %s that works', async (name, write, idOf) => {
    const onWritten = vi.fn()
    const result = await write(broadcastWrites(await tabWithProjects(), onWritten))
    expect(result.ok).toBe(true)
    expect(onWritten.mock.calls).toEqual([[{ id: idOf(result), deleted: name === 'remove' }]])
  })

  it.each(WRITES)('tells nobody about a refused %s', async (_, write) => {
    const adapter = createMemoryStoreAdapter()
    await tabWithProjects(adapter)
    const library = createProjectLibrary(createProjectStore(refusingAdapter(adapter)))
    await library.open('p1')
    await library.open('p2')
    const onWritten = vi.fn()
    const result = await write(broadcastWrites(library, onWritten))
    expect(result.ok).toBe(false)
    expect(onWritten).not.toHaveBeenCalled()
  })

  it('passes every other call through', async () => {
    const onWritten = vi.fn()
    const library = broadcastWrites(await tabWithProjects(), onWritten)
    expect((await library.list()).projects.map(({ id }) => id).toSorted()).toEqual([
      'p1',
      'p2',
      'p3',
      'p4',
    ])
    expect(onWritten).not.toHaveBeenCalled()
  })
})

describe('trackOpens', () => {
  const opened = (id) => ({ type: STORE_STATUS_EVENT.projectOpened, id })

  it('clears the mark of a project that opens', async () => {
    const dispatch = vi.fn()
    const result = await trackOpens(await tabWithProjects(), dispatch).open('p1')
    expect(result.ok).toBe(true)
    expect(dispatch.mock.calls).toEqual([[opened('p1')]])
  })

  it.each([
    ['changes', (otherTab) => otherTab.save(project('p1', 'Elsewhere')), FRESHNESS.changed],
    ['deletes', (otherTab) => otherTab.remove('p1'), FRESHNESS.deleted],
  ])('marks it again when another tab %s it while it opened', async (_, write, freshness) => {
    const adapter = createMemoryStoreAdapter()
    const otherTab = createProjectLibrary(createProjectStore(adapter))
    const race = { armed: false }
    // double-waiver: B1 - the adapter fronts the IndexedDB connection; the other tab's write is
    // made through a real library just after this tab's read, before trackOpens checks.
    const thisTab = await tabWithProjects({
      ...adapter,
      getRecord: async (id) => {
        const record = await adapter.getRecord(id)
        if (race.armed) {
          race.armed = false
          await write(otherTab)
        }
        return record
      },
    })
    await otherTab.open('p1')
    race.armed = true
    const dispatch = vi.fn()
    await trackOpens(thisTab, dispatch).open('p1')
    expect(dispatch.mock.calls).toEqual([[opened('p1')], [toElsewhereEvent('p1', freshness)]])
  })

  it('reports nothing for a project that does not open', async () => {
    const dispatch = vi.fn()
    const result = await trackOpens(await tabWithProjects(), dispatch).open('missing')
    expect(result.problems.map(({ code }) => code)).toEqual(['STORE_PROJECT_NOT_FOUND'])
    expect(dispatch).not.toHaveBeenCalled()
  })
})
