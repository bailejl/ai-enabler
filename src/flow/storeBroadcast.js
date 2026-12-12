// What tabs on one browser store tell each other: each write that works is broadcast as
// `{ id, deleted }`, and a tab that hears one checks whether the project it read is still the
// stored one. The channel itself is browser glue (src/shell/storeChannel.js).

import { FRESHNESS, STORE_CODES } from './storeRevision.js'
import { STORE_STATUS_EVENT } from './storeStatus.js'

/**
 * Wraps a library so each write that works calls `onWritten({ id, deleted })`, for other tabs to
 * hear: a save, rename, create, duplicate or import of `id`, or a remove (`deleted` true).
 * @param {object} library
 * @param {(message: { id: string, deleted: boolean }) => void} onWritten
 */
export const broadcastWrites = (library, onWritten) => {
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
 * A message from another tab as `{ id, deleted }`, or null when it is not one `broadcastWrites`
 * sends: another tab is the same app, but its message is still checked before it is used.
 */
export const parseWriteMessage = (message) =>
  typeof message?.id === 'string' && typeof message.deleted === 'boolean'
    ? { id: message.id, deleted: message.deleted }
    : null

const ELSEWHERE_CODE_BY_FRESHNESS = Object.freeze({
  [FRESHNESS.changed]: STORE_CODES.changedElsewhere,
  [FRESHNESS.deleted]: STORE_CODES.deletedElsewhere,
})

/**
 * The event for a project another tab wrote, given this store's `checkFreshness` of it:
 * writtenElsewhere with the matching code, or null when this tab still has the stored version or
 * never read it.
 */
export const toElsewhereEvent = (id, freshness) => {
  const code = ELSEWHERE_CODE_BY_FRESHNESS[freshness]
  return code === undefined ? null : { type: STORE_STATUS_EVENT.writtenElsewhere, id, code }
}

/**
 * Wraps a library so a project that opens is reported through `dispatch` as projectOpened, which
 * clears any mark that another tab wrote it, and is then checked again: a write another tab made
 * just after this read, whose message may have been handled before the open finished, marks it
 * once more instead of being lost.
 * @param {{ open: Function, checkFreshness: Function }} library
 * @param {(event: object) => void} dispatch
 */
export const trackOpens = (library, dispatch) => ({
  ...library,
  open: async (id) => {
    const opened = await library.open(id)
    if (!opened.ok) return opened
    dispatch({ type: STORE_STATUS_EVENT.projectOpened, id })
    const event = toElsewhereEvent(id, await library.checkFreshness(id))
    if (event !== null) dispatch(event)
    return opened
  },
})
