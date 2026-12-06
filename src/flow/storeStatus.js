// The storage problems the app shows: the problems of the last failed save, kept until a save of
// the same project works, and shown only with that project open.

import { problem } from './diagnostics/problem.js'
import { STORE_CODES } from './storeRevision.js'

export const INITIAL_STORE_STATUS = Object.freeze({
  failedSaves: Object.freeze({}),
  elsewhereCodes: Object.freeze({}),
  isOutdated: false,
})

export const STORE_STATUS_EVENT = Object.freeze({
  saveFailed: 'saveFailed',
  saveSucceeded: 'saveSucceeded',
  tabOutdated: 'tabOutdated',
  writtenElsewhere: 'writtenElsewhere',
  projectOpened: 'projectOpened',
})

const isElsewhereCode = (code) =>
  code === STORE_CODES.changedElsewhere || code === STORE_CODES.deletedElsewhere

const withoutKey = (record, key) =>
  Object.fromEntries(Object.entries(record).filter(([id]) => id !== key))

// State with project `id` marked as changed or deleted elsewhere with `code`.
const markElsewhere = (state, id, code) => ({
  ...state,
  elsewhereCodes: { ...state.elsewhereCodes, [id]: code },
})

// State with project `id` no longer marked as written elsewhere.
const clearElsewhere = (state, id) =>
  Object.hasOwn(state.elsewhereCodes, id)
    ? { ...state, elsewhereCodes: withoutKey(state.elsewhereCodes, id) }
    : state

const failSave = (state, { id, problems }) => {
  const code = problems[0]?.code
  const failed = {
    ...state,
    failedSaves: { ...state.failedSaves, [id]: problems },
    isOutdated: state.isOutdated || code === STORE_CODES.tabOutdated,
  }
  return isElsewhereCode(code) ? markElsewhere(failed, id, code) : failed
}

const succeedSave = (state, { id }) => {
  const saved = Object.hasOwn(state.failedSaves, id)
    ? { ...state, failedSaves: withoutKey(state.failedSaves, id) }
    : state
  return clearElsewhere(saved, id)
}

/**
 * State: `{ failedSaves: { [id]: problems }, elsewhereCodes: { [id]: code }, isOutdated }`.
 * `failedSaves` has one entry per project whose last save failed. `elsewhereCodes` marks each project
 * another tab changed or deleted after this tab read it, with STORE_CHANGED_ELSEWHERE or
 * STORE_DELETED_ELSEWHERE; opening the project again or a save of it that works clears it.
 * `isOutdated` is set once a newer version of the app took the storage over (it never clears: only
 * a reload makes this tab current again).
 * Events: `{ type: 'saveFailed', id, problems }`, `{ type: 'saveSucceeded', id }`,
 * `{ type: 'tabOutdated' }`, `{ type: 'writtenElsewhere', id, code }`, `{ type: 'projectOpened',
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
    case STORE_STATUS_EVENT.writtenElsewhere:
      return isElsewhereCode(event.code) ? markElsewhere(state, event.id, event.code) : state
    case STORE_STATUS_EVENT.projectOpened:
      return clearElsewhere(state, event.id)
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
 * Wraps a library so a write that works for project `id` (a save, a rename, a remove or an
 * import, from any page) calls `onStored(id)`: that project's stored file is now what the user last kept, so an
 * earlier failed save of it no longer stands. A homepage write comes only after the project's page
 * was left, which dropped its unsaved change, so nothing unsaved is hidden by clearing it.
 * @param {{ save: Function, rename: Function, remove: Function, importNew: Function }} library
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
    // An import may store an id freed by a delete in another tab, whose save had failed here.
    importNew: async (file) => {
      const imported = await library.importNew(file)
      return imported.ok ? stored(imported.project.project.id, imported) : imported
    },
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
export const hasUnsavedWork = ({ persistent, storeStatus }, openId) =>
  !persistent || (openId !== null && Object.hasOwn(storeStatus.failedSaves, openId))

export const NOT_SAVED_NOTICE = 'Not saved in this browser. Export to keep your work.'

// Why this tab cannot save: out of date (on every page), else the open project was changed or
// deleted in another tab. Null when neither holds.
const cannotSaveText = ({ isOutdated, elsewhereCodes }, openId) => {
  if (isOutdated) return problem(STORE_CODES.tabOutdated).message
  if (openId !== null && Object.hasOwn(elsewhereCodes, openId)) {
    return problem(elsewhereCodes[openId]).message
  }
  return null
}

/**
 * The lasting notice's text, or null when none shows: why this tab cannot save (out of date, or
 * the open project changed or deleted in another tab), followed by "Not saved in this browser"
 * when `hasUnsavedWork`. The unsaved warning is never hidden by the other.
 * @param {{ persistent: boolean, storeStatus: object }} store
 * @param {string | null} openId
 */
export const storeNoticeText = (store, openId) => {
  const texts = [
    cannotSaveText(store.storeStatus, openId),
    hasUnsavedWork(store, openId) ? NOT_SAVED_NOTICE : null,
  ].filter((text) => text !== null)
  return texts.length === 0 ? null : texts.join(' ')
}

/**
 * True when leaving the open project inside the app asks first: its last change is not stored.
 * In a tab that keeps projects in memory, moving between pages loses nothing, so it does not ask.
 */
export const asksBeforeLeaving = (storeStatus, openId) =>
  openId !== null && Object.hasOwn(storeStatus.failedSaves, openId)
