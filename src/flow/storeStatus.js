// The storage problems the app shows: the problems of the last failed save, kept until a save of
// the same project works, and shown only with that project open.

import { problem } from './diagnostics/problem.js'

export const INITIAL_STORE_STATUS = Object.freeze({
  failedSaves: Object.freeze({}),
  elsewhere: Object.freeze({}),
  isOutdated: false,
})

export const STORE_STATUS_EVENT = Object.freeze({
  saveFailed: 'saveFailed',
  saveSucceeded: 'saveSucceeded',
  tabOutdated: 'tabOutdated',
  changedElsewhere: 'changedElsewhere',
  projectOpened: 'projectOpened',
})

const TAB_OUTDATED = 'STORE_TAB_OUTDATED'

/** The codes of a project another tab changed or deleted after this tab read it. */
export const ELSEWHERE_CODES = Object.freeze({
  changed: 'STORE_CHANGED_ELSEWHERE',
  deleted: 'STORE_DELETED_ELSEWHERE',
})

const isElsewhereCode = (code) => Object.values(ELSEWHERE_CODES).includes(code)

const withoutKey = (record, key) =>
  Object.fromEntries(Object.entries(record).filter(([id]) => id !== key))

// State with project `id` marked as changed elsewhere with `code`, or unmarked for null.
const markElsewhere = (state, id, code) => {
  if (code !== null) return { ...state, elsewhere: { ...state.elsewhere, [id]: code } }
  return Object.hasOwn(state.elsewhere, id)
    ? { ...state, elsewhere: withoutKey(state.elsewhere, id) }
    : state
}

const failSave = (state, { id, problems }) => {
  const code = problems[0]?.code
  const failed = {
    ...state,
    failedSaves: { ...state.failedSaves, [id]: problems },
    isOutdated: state.isOutdated || code === TAB_OUTDATED,
  }
  return isElsewhereCode(code) ? markElsewhere(failed, id, code) : failed
}

const succeedSave = (state, { id }) => {
  const saved = Object.hasOwn(state.failedSaves, id)
    ? { ...state, failedSaves: withoutKey(state.failedSaves, id) }
    : state
  return markElsewhere(saved, id, null)
}

/**
 * State: `{ failedSaves: { [id]: problems }, elsewhere: { [id]: code }, isOutdated }`.
 * `failedSaves` has one entry per project whose last save failed. `elsewhere` marks each project
 * another tab changed or deleted after this tab read it, with STORE_CHANGED_ELSEWHERE or
 * STORE_DELETED_ELSEWHERE; opening the project again or a save of it that works clears it.
 * `isOutdated` is set once a newer version of the app took the storage over (it never clears: only
 * a reload makes this tab current again).
 * Events: `{ type: 'saveFailed', id, problems }`, `{ type: 'saveSucceeded', id }`,
 * `{ type: 'tabOutdated' }`, `{ type: 'changedElsewhere', id, code }`, `{ type: 'projectOpened',
 * id }`. A failed save whose first problem is STORE_TAB_OUTDATED also marks the tab out of date,
 * and one whose first problem is an elsewhere code also marks the project.
 */
export const reduceStoreStatus = (state, event) => {
  switch (event.type) {
    case STORE_STATUS_EVENT.tabOutdated:
      return state.isOutdated ? state : { ...state, isOutdated: true }
    case STORE_STATUS_EVENT.saveFailed:
      return failSave(state, event)
    case STORE_STATUS_EVENT.saveSucceeded:
      return succeedSave(state, event)
    case STORE_STATUS_EVENT.changedElsewhere:
      return isElsewhereCode(event.code) ? markElsewhere(state, event.id, event.code) : state
    case STORE_STATUS_EVENT.projectOpened:
      return markElsewhere(state, event.id, null)
    default:
      return state
  }
}

/** The event a save's result gives for project `id`. */
export const toStoreStatusEvent = (id, saved) =>
  saved.ok
    ? { type: STORE_STATUS_EVENT.saveSucceeded, id }
    : { type: STORE_STATUS_EVENT.saveFailed, id, problems: saved.problems }

/** What a write the store refused announces, such as "Not saved. This change could not be ...". */
export const notSavedAnnouncement = (problems) => `Not saved. ${problems[0].message}`

/**
 * Wraps a library so a write that works for project `id` (a save, a rename or a remove, from any
 * page) calls `onStored(id)`: that project's stored file is now what the user last kept, so an
 * earlier failed save of it no longer stands. A homepage write comes only after the project's page
 * was left, which dropped its unsaved change, so nothing unsaved is hidden by clearing it.
 * @param {{ save: Function, rename: Function, remove: Function }} library
 * @param {(id: string) => void} onStored
 */
export const trackStoredWrites = (library, onStored) => {
  const stored = (id, result) => {
    if (result.ok) onStored(id)
    return result
  }
  return {
    ...library,
    save: async (memoryProject, options) =>
      stored(memoryProject.project.id, await library.save(memoryProject, options)),
    rename: async (id, name) => stored(id, await library.rename(id, name)),
    remove: async (id) => stored(id, await library.remove(id)),
  }
}

/** The storage problems to list with project `id` open, empty when its last save worked. */
export const storeProblemsOf = (state, id) =>
  Object.hasOwn(state.failedSaves, id) ? state.failedSaves[id] : []

/**
 * True when the page shows the lasting "Not saved in this browser" notice: the browser is not
 * keeping projects at all (`persistent` false), or the open project's last save failed.
 * @param {{ persistent: boolean, storeStatus: object }} store
 * @param {string | null} openId the open project's id, or null on a page with no map
 */
export const showsStoreNotice = ({ persistent, storeStatus }, openId) =>
  !persistent || (openId !== null && Object.hasOwn(storeStatus.failedSaves, openId))

export const NOT_SAVED_NOTICE = 'Not saved in this browser. Export to keep your work.'

/**
 * The lasting notice's text, or null when none shows: the out-of-date tab's message first (on every
 * page), then, with a project open that another tab changed or deleted, that code's message, then
 * "Not saved in this browser" when `showsStoreNotice`.
 * @param {{ persistent: boolean, storeStatus: object }} store
 * @param {string | null} openId
 */
export const storeNoticeText = (store, openId) => {
  const { isOutdated, elsewhere } = store.storeStatus
  if (isOutdated) return problem(TAB_OUTDATED).message
  if (openId !== null && Object.hasOwn(elsewhere, openId)) return problem(elsewhere[openId]).message
  return showsStoreNotice(store, openId) ? NOT_SAVED_NOTICE : null
}

/**
 * Wraps a library so each write that works calls `onWritten({ id, deleted })`, for other tabs to
 * hear: a save, rename, create, duplicate or import of `id`, or a remove (`deleted` true).
 * @param {object} library
 * @param {(message: { id: string, deleted: boolean }) => void} onWritten
 */
export const announceWrites = (library, onWritten) => {
  const written = (id, result, deleted = false) => {
    if (result.ok) onWritten({ id, deleted })
    return result
  }
  const writtenProject = (result) =>
    result.ok ? written(result.project.project.id, result) : result
  return {
    ...library,
    save: async (memoryProject, options) =>
      written(memoryProject.project.id, await library.save(memoryProject, options)),
    rename: async (id, name) => written(id, await library.rename(id, name)),
    remove: async (id) => written(id, await library.remove(id), true),
    create: async (name, type) => writtenProject(await library.create(name, type)),
    duplicate: async (id, options) => writtenProject(await library.duplicate(id, options)),
    importNew: async (file) => writtenProject(await library.importNew(file)),
  }
}

/**
 * A message from another tab as `{ id, deleted }`, or null when it is not one `announceWrites`
 * sends: another tab is the same app, but its message is still checked before it is used.
 */
export const readWriteMessage = (message) =>
  typeof message?.id === 'string' && typeof message.deleted === 'boolean'
    ? { id: message.id, deleted: message.deleted }
    : null

/**
 * The event for a project another tab wrote, given this store's `freshness` of it (see
 * projectStore's FRESHNESS): changedElsewhere with the matching code, or null when this tab still
 * has the stored version or never read it.
 */
export const toElsewhereEvent = (id, freshness) => {
  const code = { changed: ELSEWHERE_CODES.changed, deleted: ELSEWHERE_CODES.deleted }[freshness]
  return code === undefined ? null : { type: STORE_STATUS_EVENT.changedElsewhere, id, code }
}

/**
 * True when leaving the open project inside the app asks first: its last change is not stored.
 * In a tab that keeps projects in memory, moving between pages loses nothing, so it does not ask.
 */
export const asksBeforeLeaving = (storeStatus, openId) =>
  openId !== null && Object.hasOwn(storeStatus.failedSaves, openId)
