import { describe, expect, it } from 'vitest'
import { createMemoryStoreAdapter } from './memoryStoreAdapter.js'
import { createProjectLibrary } from './projectLibrary.js'
import { createProjectStore } from './projectStore.js'
import { CURRENT_SCHEMA_VERSION } from './schema/version.js'
import { makeMemoryProject } from './testHelpers.js'
import { problem } from './diagnostics/problem.js'
import { STORE_CODES } from './storeRevision.js'
import {
  INITIAL_STORE_STATUS,
  NOT_SAVED_NOTICE,
  STORE_STATUS_EVENT,
  asksBeforeLeaving,
  notSavedAnnouncement,
  reduceStoreStatus,
  hasUnsavedWork,
  storeNoticeText,
  storeProblemsOf,
  toStoreStatusEvent,
  trackStoredWrites,
} from './storeStatus.js'

const writeFailed = [problem('STORE_WRITE_FAILED')]
const failed = (id) => ({ type: STORE_STATUS_EVENT.saveFailed, id, problems: writeFailed })
const succeeded = (id) => ({ type: STORE_STATUS_EVENT.saveSucceeded, id })
const run = (...events) => events.reduce(reduceStoreStatus, INITIAL_STORE_STATUS)

describe('reduceStoreStatus', () => {
  it('lists nothing before any save', () => {
    expect(storeProblemsOf(INITIAL_STORE_STATUS, 'p1')).toEqual([])
  })

  it('lists the problems of a failed save', () => {
    expect(storeProblemsOf(run(failed('p1')), 'p1')).toEqual(writeFailed)
  })

  it('clears them when a save of the same project works', () => {
    expect(run(failed('p1'), succeeded('p1'))).toEqual(INITIAL_STORE_STATUS)
  })

  it('keeps the failure of each project until that project saves', () => {
    const state = run(failed('p1'), failed('p2'), succeeded('p2'))
    expect(storeProblemsOf(state, 'p1')).toEqual(writeFailed)
    expect(storeProblemsOf(state, 'p2')).toEqual([])
  })

  it('keeps them when a save of another project works', () => {
    expect(storeProblemsOf(run(failed('p1'), succeeded('p2')), 'p1')).toEqual(writeFailed)
  })

  it('keeps them through a second failure until a save works', () => {
    expect(storeProblemsOf(run(failed('p1'), failed('p1')), 'p1')).toEqual(writeFailed)
    expect(storeProblemsOf(run(failed('p1'), failed('p1'), succeeded('p1')), 'p1')).toEqual([])
  })

  it('shows them only with the project whose save failed open', () => {
    expect(storeProblemsOf(run(failed('p1')), 'p2')).toEqual([])
  })

  it('ignores an event it does not know', () => {
    const state = run(failed('p1'))
    expect(reduceStoreStatus(state, { type: 'other' })).toBe(state)
  })
})

describe('toStoreStatusEvent', () => {
  it('turns a save result into its event', () => {
    expect(toStoreStatusEvent('p1', { ok: true, problems: [] })).toEqual(succeeded('p1'))
    expect(toStoreStatusEvent('p1', { ok: false, problems: writeFailed })).toEqual(failed('p1'))
  })
})

describe('hasUnsavedWork', () => {
  const store = (persistent, storeStatus = INITIAL_STORE_STATUS) => ({ persistent, storeStatus })

  it('shows on every page while the browser keeps nothing', () => {
    expect(hasUnsavedWork(store(false), null)).toBe(true)
    expect(hasUnsavedWork(store(false), 'p1')).toBe(true)
  })

  it('shows with a project open whose last save failed, until a save works', () => {
    expect(hasUnsavedWork(store(true, run(failed('p1'))), 'p1')).toBe(true)
    expect(hasUnsavedWork(store(true, run(failed('p1'), succeeded('p1'))), 'p1')).toBe(false)
  })

  it('does not show for an out-of-date tab, or a project another tab wrote, alone', () => {
    const outdated = run({ type: STORE_STATUS_EVENT.tabOutdated })
    const elsewhere = run({
      type: STORE_STATUS_EVENT.writtenElsewhere,
      id: 'p1',
      code: STORE_CODES.changedElsewhere,
    })
    expect(hasUnsavedWork(store(true, outdated), 'p1')).toBe(false)
    expect(hasUnsavedWork(store(true, elsewhere), 'p1')).toBe(false)
    expect(hasUnsavedWork(store(true, reduceStoreStatus(outdated, failed('p1'))), 'p1')).toBe(true)
  })

  it('does not show for another project, or on a page with no map, while the browser saves', () => {
    expect(hasUnsavedWork(store(true, run(failed('p2'))), 'p1')).toBe(false)
    expect(hasUnsavedWork(store(true, run(failed('p2'))), null)).toBe(false)
    expect(hasUnsavedWork(store(true), 'p1')).toBe(false)
  })
})

describe('storeNoticeText', () => {
  const store = (storeStatus, persistent = true) => ({ persistent, storeStatus })
  const outdated = { type: STORE_STATUS_EVENT.tabOutdated }
  const OUTDATED_TEXT = 'This tab is out of date. Reload the page to keep saving.'
  const outdatedSave = (id) => ({
    type: STORE_STATUS_EVENT.saveFailed,
    id,
    problems: [problem('STORE_TAB_OUTDATED')],
  })

  it('shows nothing while the tab is current and every save worked', () => {
    expect(storeNoticeText(store(INITIAL_STORE_STATUS), 'p1')).toBeNull()
  })

  it('says "Not saved in this browser" for a failed save', () => {
    expect(storeNoticeText(store(run(failed('p1'))), 'p1')).toBe(NOT_SAVED_NOTICE)
    expect(NOT_SAVED_NOTICE).toBe('Not saved in this browser. Export to keep your work.')
  })

  it('says the tab is out of date on every page once a newer app takes over', () => {
    expect(storeNoticeText(store(run(outdated)), null)).toBe(OUTDATED_TEXT)
    expect(storeNoticeText(store(run(outdated)), 'p1')).toBe(OUTDATED_TEXT)
  })

  it('marks the tab out of date when a save reports it, and keeps the failed save', () => {
    const state = run(outdatedSave('p1'))
    expect(storeNoticeText(store(state), null)).toBe(OUTDATED_TEXT)
    expect(storeNoticeText(store(state), 'p1')).toBe(`${OUTDATED_TEXT} ${NOT_SAVED_NOTICE}`)
    expect(asksBeforeLeaving(state, 'p1')).toBe(true)
  })

  it('keeps "Not saved in this browser" after the out-of-date text in a browser that keeps nothing', () => {
    expect(storeNoticeText(store(run(outdated), false), null)).toBe(
      `${OUTDATED_TEXT} ${NOT_SAVED_NOTICE}`,
    )
  })

  it('says another tab changed the open project, then "Not saved" while its save failed', () => {
    const changed = problem('STORE_CHANGED_ELSEWHERE').message
    const elsewhere = {
      type: STORE_STATUS_EVENT.writtenElsewhere,
      id: 'p1',
      code: 'STORE_CHANGED_ELSEWHERE',
    }
    expect(storeNoticeText(store(run(elsewhere)), 'p1')).toBe(changed)
    expect(storeNoticeText(store(run(elsewhere, failed('p1'))), 'p1')).toBe(
      `${changed} ${NOT_SAVED_NOTICE}`,
    )
  })

  it('stays out of date after a later save of the project works', () => {
    expect(run(outdated, failed('p1'), succeeded('p1')).isOutdated).toBe(true)
  })

  it('leaves an out-of-date state unchanged when told again', () => {
    const once = run(outdated)
    expect(reduceStoreStatus(once, outdated)).toBe(once)
  })
})

describe('asksBeforeLeaving', () => {
  it('asks while the open project has a change that is not stored', () => {
    expect(asksBeforeLeaving(run(failed('p1')), 'p1')).toBe(true)
  })

  it('does not ask once a later save of it works', () => {
    expect(asksBeforeLeaving(run(failed('p1'), succeeded('p1')), 'p1')).toBe(false)
  })

  it('does not ask for a failed save of another project', () => {
    expect(asksBeforeLeaving(run(failed('p2')), 'p1')).toBe(false)
  })

  it('does not ask for an out-of-date tab, or a project another tab wrote, alone', () => {
    const outdated = { type: STORE_STATUS_EVENT.tabOutdated }
    const elsewhere = {
      type: STORE_STATUS_EVENT.writtenElsewhere,
      id: 'p1',
      code: STORE_CODES.changedElsewhere,
    }
    expect(asksBeforeLeaving(run(outdated, elsewhere), 'p1')).toBe(false)
    expect(asksBeforeLeaving(run(outdated, failed('p1')), 'p1')).toBe(true)
  })

  it('does not ask when every save worked', () => {
    expect(asksBeforeLeaving(INITIAL_STORE_STATUS, 'p1')).toBe(false)
  })

  it('does not ask on a page with no project open', () => {
    expect(asksBeforeLeaving(run(failed('null')), null)).toBe(false)
  })
})

describe('notSavedAnnouncement', () => {
  it('reads as "Not saved." and the first problem', () => {
    expect(notSavedAnnouncement([problem('STORE_WRITE_FAILED')])).toBe(
      `Not saved. ${problem('STORE_WRITE_FAILED').message}`,
    )
  })
})

describe('trackStoredWrites', () => {
  const project = (name) => makeMemoryProject({ project: { id: 'p1', name } })
  // A library over `adapter` that has stored and read project p1; a new id is n1.
  const libraryWithP1 = async (adapter) => {
    const library = createProjectLibrary(createProjectStore(adapter), { newId: () => 'n1' })
    await library.save(project('Checkout'))
    return library
  }
  const tracked = (library) => {
    const stored = []
    return { stored, library: trackStoredWrites(library, (id) => stored.push(id)) }
  }
  // Each write, and the id it stores: an import of a file whose id is taken stores a new id.
  const CALLS = [
    ['save', (library) => library.save(project('Edited')), 'p1'],
    ['rename', (library) => library.rename('p1', 'Payments'), 'p1'],
    ['remove', (library) => library.remove('p1'), 'p1'],
    [
      'importNew',
      (library) =>
        library.importNew({ schemaVersion: CURRENT_SCHEMA_VERSION, ...project('Imported') }),
      'n1',
    ],
  ]

  it.each(CALLS)('reports the project a %s stored', async (_name, call, id) => {
    const { stored, library } = tracked(await libraryWithP1(createMemoryStoreAdapter()))
    expect((await call(library)).ok).toBe(true)
    expect(stored).toEqual([id])
  })

  it.each(CALLS)('reports nothing for a %s the store refused', async (_name, call) => {
    const adapter = createMemoryStoreAdapter()
    await libraryWithP1(adapter)
    // double-waiver: B1 - the adapter fronts the IndexedDB connection; fault injected at the port
    const refusing = {
      ...adapter,
      put: () => Promise.reject(new Error('quota')),
      remove: () => Promise.reject(new Error('quota')),
    }
    const library = createProjectLibrary(createProjectStore(refusing))
    await library.open('p1')
    const { stored, library: watched } = tracked(library)
    expect((await call(watched)).ok).toBe(false)
    expect(stored).toEqual([])
  })

  it('passes every other call through', async () => {
    const { stored, library } = tracked(await libraryWithP1(createMemoryStoreAdapter()))
    expect((await library.list()).projects.map(({ id }) => id)).toEqual(['p1'])
    expect(stored).toEqual([])
  })
})

describe('a project another tab changed', () => {
  const store = (storeStatus) => ({ persistent: true, storeStatus })
  const elsewhere = (id, code) => ({ type: STORE_STATUS_EVENT.writtenElsewhere, id, code })
  const opened = (id) => ({ type: STORE_STATUS_EVENT.projectOpened, id })
  const CHANGED =
    'This project was changed in another tab. Reload the page to see the latest version.'
  const DELETED = 'This project was deleted in another tab. Export to keep this copy.'

  it('says so with that project open, and nowhere else', () => {
    const state = run(elsewhere('p1', STORE_CODES.changedElsewhere))
    expect(storeNoticeText(store(state), 'p1')).toBe(CHANGED)
    expect(storeNoticeText(store(state), 'p2')).toBeNull()
    expect(storeNoticeText(store(state), null)).toBeNull()
  })

  it('says a deleted project was deleted, and to export it', () => {
    const state = run(elsewhere('p1', STORE_CODES.deletedElsewhere))
    expect(storeNoticeText(store(state), 'p1')).toBe(DELETED)
  })

  it('says so after a save refused for it, which also asks before leaving', () => {
    const refused = {
      type: STORE_STATUS_EVENT.saveFailed,
      id: 'p1',
      problems: [problem('STORE_CHANGED_ELSEWHERE')],
    }
    const state = run(refused)
    expect(storeNoticeText(store(state), 'p1')).toBe(`${CHANGED} ${NOT_SAVED_NOTICE}`)
    expect(asksBeforeLeaving(state, 'p1')).toBe(true)
  })

  it('clears when the project is opened again or a save of it works', () => {
    const marked = elsewhere('p1', STORE_CODES.changedElsewhere)
    expect(run(marked, opened('p1'))).toEqual(INITIAL_STORE_STATUS)
    expect(run(marked, succeeded('p1'))).toEqual(INITIAL_STORE_STATUS)
  })

  it('ignores an event with an unknown code, and an opened project it never marked', () => {
    expect(run(elsewhere('p1', 'NOPE'))).toBe(INITIAL_STORE_STATUS)
    expect(run(opened('p1'))).toBe(INITIAL_STORE_STATUS)
  })

  it('keeps the out-of-date notice first', () => {
    const outdated = { type: STORE_STATUS_EVENT.tabOutdated }
    const state = run(elsewhere('p1', STORE_CODES.changedElsewhere), outdated)
    expect(storeNoticeText(store(state), 'p1')).toBe(problem('STORE_TAB_OUTDATED').message)
  })
})
