import { describe, expect, it, vi } from 'vitest'
import { makeMemoryProject } from './testHelpers.js'
import { problem } from './diagnostics/problem.js'
import {
  announceWrites,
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

describe('announceWrites', () => {
  const project = (id) => makeMemoryProject({ project: { id } })
  const created = (id) => ({ ok: true, problems: [], project: project(id) })
  const refused = { ok: false, problems: [problem('STORE_WRITE_FAILED')] }
  const worked = { ok: true, problems: [] }
  const fakeLibrary = (result) => ({
    save: async () => result ?? worked,
    rename: async () => result ?? worked,
    remove: async () => result ?? worked,
    create: async () => result ?? created('new'),
    duplicate: async () => result ?? created('copy'),
    importNew: async () => result ?? created('imported'),
    list: async () => 'listed',
  })
  // Each write, how it is called, and what a write that works announces.
  const WRITES = [
    ['save', (library) => library.save(project('p1')), { id: 'p1', deleted: false }],
    ['rename', (library) => library.rename('p2', 'Name'), { id: 'p2', deleted: false }],
    ['remove', (library) => library.remove('p3'), { id: 'p3', deleted: true }],
    ['create', (library) => library.create('Name', 'office'), { id: 'new', deleted: false }],
    ['duplicate', (library) => library.duplicate('p4'), { id: 'copy', deleted: false }],
    ['importNew', (library) => library.importNew({}), { id: 'imported', deleted: false }],
  ]

  it.each(WRITES)('tells other tabs about a %s that works', async (_, write, message) => {
    const onWritten = vi.fn()
    await write(announceWrites(fakeLibrary(), onWritten))
    expect(onWritten.mock.calls).toEqual([[message]])
  })

  it.each(WRITES)('tells nobody about a refused %s', async (_, write) => {
    const onWritten = vi.fn()
    expect(await write(announceWrites(fakeLibrary(refused), onWritten))).toBe(refused)
    expect(onWritten).not.toHaveBeenCalled()
  })

  it('passes every other call through', async () => {
    expect(await announceWrites(fakeLibrary(), vi.fn()).list()).toBe('listed')
  })
})

describe('trackOpens', () => {
  const opened = { ok: true, problems: [], project: makeMemoryProject() }
  const fakeLibrary = (openResult, freshness) => ({
    open: async () => openResult,
    checkFreshness: async () => freshness,
  })

  it('clears the mark of a project that opens', async () => {
    const dispatch = vi.fn()
    const library = trackOpens(fakeLibrary(opened, FRESHNESS.current), dispatch)
    expect(await library.open('p1')).toBe(opened)
    expect(dispatch.mock.calls).toEqual([[{ type: STORE_STATUS_EVENT.projectOpened, id: 'p1' }]])
  })

  it('marks it again when another tab wrote it while it opened', async () => {
    const dispatch = vi.fn()
    await trackOpens(fakeLibrary(opened, FRESHNESS.changed), dispatch).open('p1')
    expect(dispatch.mock.calls).toEqual([
      [{ type: STORE_STATUS_EVENT.projectOpened, id: 'p1' }],
      [toElsewhereEvent('p1', FRESHNESS.changed)],
    ])
  })

  it('reports nothing for a project that does not open', async () => {
    const dispatch = vi.fn()
    const missing = { ok: false, problems: [problem('STORE_PROJECT_NOT_FOUND')] }
    expect(await trackOpens(fakeLibrary(missing), dispatch).open('p1')).toBe(missing)
    expect(dispatch).not.toHaveBeenCalled()
  })
})
