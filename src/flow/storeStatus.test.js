import { describe, expect, it } from 'vitest'
import { makeMemoryProject } from './testHelpers.js'
import { problem } from './diagnostics/problem.js'
import { FRESHNESS } from './projectStore.js'
import {
  ELSEWHERE_CODES,
  INITIAL_STORE_STATUS,
  NOT_SAVED_NOTICE,
  STORE_STATUS_EVENT,
  announceWrites,
  asksBeforeLeaving,
  notSavedAnnouncement,
  readWriteMessage,
  reduceStoreStatus,
  showsStoreNotice,
  storeNoticeText,
  storeProblemsOf,
  toElsewhereEvent,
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

describe('showsStoreNotice', () => {
  const store = (persistent, storeStatus = INITIAL_STORE_STATUS) => ({ persistent, storeStatus })

  it('shows on every page while the browser keeps nothing', () => {
    expect(showsStoreNotice(store(false), null)).toBe(true)
    expect(showsStoreNotice(store(false), 'p1')).toBe(true)
  })

  it('shows with a project open whose last save failed, until a save works', () => {
    expect(showsStoreNotice(store(true, run(failed('p1'))), 'p1')).toBe(true)
    expect(showsStoreNotice(store(true, run(failed('p1'), succeeded('p1'))), 'p1')).toBe(false)
  })

  it('does not show for another project, or on a page with no map, while the browser saves', () => {
    expect(showsStoreNotice(store(true, run(failed('p2'))), 'p1')).toBe(false)
    expect(showsStoreNotice(store(true, run(failed('p2'))), null)).toBe(false)
    expect(showsStoreNotice(store(true), 'p1')).toBe(false)
  })
})

describe('storeNoticeText for an out-of-date tab', () => {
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
    expect(asksBeforeLeaving(state, 'p1')).toBe(true)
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
  const refused = { ok: false, problems: [problem('STORE_WRITE_FAILED')] }
  const tracked = (result) => {
    const stored = []
    const library = {
      list: async () => 'listed',
      save: async () => result,
      rename: async () => result,
      remove: async () => result,
    }
    return { stored, library: trackStoredWrites(library, (id) => stored.push(id)) }
  }
  const CALLS = [
    ['save', (library) => library.save(makeMemoryProject({ project: { id: 'p1' } }))],
    ['rename', (library) => library.rename('p1', 'Payments')],
    ['remove', (library) => library.remove('p1')],
  ]

  it.each(CALLS)('reports the project of a %s that works', async (_name, call) => {
    const { stored, library } = tracked({ ok: true, problems: [] })
    expect(await call(library)).toEqual({ ok: true, problems: [] })
    expect(stored).toEqual(['p1'])
  })

  it.each(CALLS)('reports nothing for a %s the store refused', async (_name, call) => {
    const { stored, library } = tracked(refused)
    expect(await call(library)).toBe(refused)
    expect(stored).toEqual([])
  })

  it('passes every other call through', async () => {
    const { stored, library } = tracked(refused)
    expect(await library.list()).toBe('listed')
    expect(stored).toEqual([])
  })
})

describe('a project another tab changed', () => {
  const store = (storeStatus) => ({ persistent: true, storeStatus })
  const elsewhere = (id, code) => ({ type: STORE_STATUS_EVENT.changedElsewhere, id, code })
  const opened = (id) => ({ type: STORE_STATUS_EVENT.projectOpened, id })
  const CHANGED =
    'This project was changed in another tab. Reload the page to see the latest version.'
  const DELETED = 'This project was deleted in another tab. Export to keep this copy.'

  it('says so with that project open, and nowhere else', () => {
    const state = run(elsewhere('p1', ELSEWHERE_CODES.changed))
    expect(storeNoticeText(store(state), 'p1')).toBe(CHANGED)
    expect(storeNoticeText(store(state), 'p2')).toBeNull()
    expect(storeNoticeText(store(state), null)).toBeNull()
  })

  it('says a deleted project was deleted, and to export it', () => {
    const state = run(elsewhere('p1', ELSEWHERE_CODES.deleted))
    expect(storeNoticeText(store(state), 'p1')).toBe(DELETED)
  })

  it('says so after a save refused for it, which also asks before leaving', () => {
    const refused = {
      type: STORE_STATUS_EVENT.saveFailed,
      id: 'p1',
      problems: [problem('STORE_CHANGED_ELSEWHERE')],
    }
    const state = run(refused)
    expect(storeNoticeText(store(state), 'p1')).toBe(CHANGED)
    expect(asksBeforeLeaving(state, 'p1')).toBe(true)
  })

  it('clears when the project is opened again or a save of it works', () => {
    const marked = elsewhere('p1', ELSEWHERE_CODES.changed)
    expect(run(marked, opened('p1'))).toEqual(INITIAL_STORE_STATUS)
    expect(run(marked, succeeded('p1'))).toEqual(INITIAL_STORE_STATUS)
  })

  it('ignores an event with an unknown code, and an opened project it never marked', () => {
    expect(run(elsewhere('p1', 'NOPE'))).toBe(INITIAL_STORE_STATUS)
    expect(run(opened('p1'))).toBe(INITIAL_STORE_STATUS)
  })

  it('keeps the out-of-date notice first', () => {
    const outdated = { type: STORE_STATUS_EVENT.tabOutdated }
    const state = run(elsewhere('p1', ELSEWHERE_CODES.changed), outdated)
    expect(storeNoticeText(store(state), 'p1')).toBe(problem('STORE_TAB_OUTDATED').message)
  })
})

describe('toElsewhereEvent', () => {
  it('marks a project that changed or was deleted since this tab read it', () => {
    expect(toElsewhereEvent('p1', FRESHNESS.changed)).toEqual({
      type: STORE_STATUS_EVENT.changedElsewhere,
      id: 'p1',
      code: ELSEWHERE_CODES.changed,
    })
    expect(toElsewhereEvent('p1', FRESHNESS.deleted).code).toBe(ELSEWHERE_CODES.deleted)
  })

  it('gives nothing for a project this tab has current or never read', () => {
    expect(toElsewhereEvent('p1', FRESHNESS.current)).toBeNull()
    expect(toElsewhereEvent('p1', FRESHNESS.unknown)).toBeNull()
  })
})

describe('readWriteMessage', () => {
  it('keeps the id and whether it was deleted', () => {
    expect(readWriteMessage({ id: 'p1', deleted: false, extra: 1 })).toEqual({
      id: 'p1',
      deleted: false,
    })
  })

  it.each([null, 'p1', { id: 1, deleted: false }, { id: 'p1' }, { id: 'p1', deleted: 'yes' }])(
    'refuses %j',
    (message) => {
      expect(readWriteMessage(message)).toBeNull()
    },
  )
})

describe('announceWrites', () => {
  const project = (id) => makeMemoryProject({ project: { id } })
  const created = (id) => ({ ok: true, problems: [], project: project(id) })
  const refusedWrite = { ok: false, problems: [problem('STORE_WRITE_FAILED')] }
  const fakeLibrary = (result) => ({
    save: async () => result ?? { ok: true, problems: [] },
    rename: async () => result ?? { ok: true, problems: [] },
    remove: async () => result ?? { ok: true, problems: [] },
    create: async () => result ?? created('new'),
    duplicate: async () => result ?? created('copy'),
    importNew: async () => result ?? created('imported'),
    list: async () => 'listed',
  })
  const announced = (result) => {
    const heard = []
    const library = announceWrites(fakeLibrary(result), (message) => heard.push(message))
    return { heard, library }
  }

  it('tells other tabs about every write that works', async () => {
    const { heard, library } = announced()
    await library.save(project('p1'))
    await library.rename('p2', 'Name')
    await library.remove('p3')
    await library.create('Name', 'office')
    await library.duplicate('p4')
    await library.importNew({})
    expect(heard).toEqual([
      { id: 'p1', deleted: false },
      { id: 'p2', deleted: false },
      { id: 'p3', deleted: true },
      { id: 'new', deleted: false },
      { id: 'copy', deleted: false },
      { id: 'imported', deleted: false },
    ])
    expect(await library.list()).toBe('listed')
  })

  it('tells nobody about a refused write', async () => {
    const { heard, library } = announced(refusedWrite)
    await library.save(project('p1'))
    await library.remove('p3')
    await library.create('Name')
    expect(heard).toEqual([])
  })
})
